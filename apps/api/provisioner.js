import { Client } from "ssh2";

// In-memory job tracking (ephemeral — lost on API restart)
const jobs = new Map();

const STEP_NAMES = [
  "connect",
  "system_update",
  "install_packages",
  "install_docker",
  "install_nodejs",
  "configure_firewall",
  "clone_repo",
  "build_docker_image",
  "setup_spawn_agent",
  "start_spawn_agent",
  "health_check",
  "done",
];

const STEP_LABELS = {
  connect: "Connecting via SSH",
  system_update: "Updating system packages",
  install_packages: "Installing essential packages",
  install_docker: "Installing Docker",
  install_nodejs: "Installing Node.js 22 + pnpm + PM2",
  configure_firewall: "Configuring firewall (UFW)",
  clone_repo: "Cloning SpawnClaw repository",
  build_docker_image: "Building Docker runtime image",
  setup_spawn_agent: "Setting up spawn-agent",
  start_spawn_agent: "Starting spawn-agent with PM2",
  health_check: "Verifying spawn-agent health",
  done: "Provisioning complete",
};

function createJob(providerId) {
  const job = {
    providerId,
    status: "running",
    startedAt: new Date().toISOString(),
    currentStep: 0,
    steps: STEP_NAMES.map((name) => ({
      name,
      label: STEP_LABELS[name],
      status: "pending",
      output: "",
    })),
    error: null,
  };
  jobs.set(providerId, job);
  return job;
}

function updateStep(job, stepIndex, status, output) {
  if (job.steps[stepIndex]) {
    job.steps[stepIndex].status = status;
    if (output) job.steps[stepIndex].output = output;
  }
  job.currentStep = stepIndex;
}

function execRemote(conn, cmd, { timeout = 300000 } = {}) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new Error(
          `Command timed out after ${timeout / 1000}s: ${cmd.slice(0, 80)}`,
        ),
      );
    }, timeout);

    conn.exec(cmd, (err, stream) => {
      if (err) {
        clearTimeout(timer);
        return reject(err);
      }
      let stdout = "";
      let stderr = "";
      stream.on("data", (d) => {
        stdout += d.toString();
      });
      stream.stderr.on("data", (d) => {
        stderr += d.toString();
      });
      stream.on("close", (code) => {
        clearTimeout(timer);
        if (code !== 0) {
          reject(
            new Error(
              `Exit code ${code}: ${stderr.slice(-500) || stdout.slice(-500)}`,
            ),
          );
        } else {
          resolve(stdout);
        }
      });
    });
  });
}

export function getJob(providerId) {
  const job = jobs.get(providerId);
  if (!job) return null;
  // Return a clean copy without the SSH connection object (not serializable)
  const { _conn, ...safeJob } = job;
  return safeJob;
}

export function cancelJob(providerId) {
  const job = jobs.get(providerId);
  if (!job || job.status !== "running") return false;
  job.status = "cancelled";
  job.error = "Cancelled by admin";
  // If there's a connection reference, end it
  if (job._conn) {
    try {
      job._conn.end();
    } catch {}
  }
  return true;
}

export async function startProvisioning(
  providerId,
  sshConfig,
  providerSecret,
  repoUrl,
) {
  // Don't allow duplicate jobs
  const existing = jobs.get(providerId);
  if (existing && existing.status === "running") {
    throw new Error("Provisioning already in progress for this provider");
  }

  const job = createJob(providerId);
  const conn = new Client();
  job._conn = conn;

  // Run async — don't await (fire-and-forget)
  runProvisioning(job, conn, sshConfig, providerSecret, repoUrl).catch(
    (err) => {
      console.error(`Provisioning failed for ${providerId}:`, err.message);
      if (job.status === "running") {
        job.status = "failed";
        job.error = err.message;
        // Mark current step as failed
        const currentStep = job.steps.find((s) => s.status === "running");
        if (currentStep) currentStep.status = "failed";
      }
      try {
        conn.end();
      } catch {}
    },
  );

  return { status: "started", providerId };
}

async function runProvisioning(job, conn, sshConfig, providerSecret, repoUrl) {
  const {
    host,
    port = 22,
    username = "root",
    password,
    privateKey,
  } = sshConfig;

  // Step 0: Connect
  updateStep(job, 0, "running");
  await new Promise((resolve, reject) => {
    conn.on("ready", resolve);
    conn.on("error", reject);
    const connectOpts = {
      host,
      port,
      username,
      readyTimeout: 30000,
    };
    if (privateKey) {
      connectOpts.privateKey = privateKey;
    } else if (password) {
      connectOpts.password = password;
    }
    conn.connect(connectOpts);
  });
  updateStep(job, 0, "done", `Connected to ${host}:${port} as ${username}`);
  if (job.status !== "running") return;

  // Step 1: System Update
  updateStep(job, 1, "running");
  await execRemote(
    conn,
    "export DEBIAN_FRONTEND=noninteractive && apt-get update -y && apt-get upgrade -y",
    { timeout: 600000 },
  );
  updateStep(job, 1, "done", "System packages updated");
  if (job.status !== "running") return;

  // Step 2: Install Essential Packages
  updateStep(job, 2, "running");
  await execRemote(
    conn,
    `export DEBIAN_FRONTEND=noninteractive && apt-get install -y \\
    curl wget git build-essential ca-certificates gnupg lsb-release ufw htop unzip software-properties-common`,
    { timeout: 300000 },
  );
  updateStep(job, 2, "done", "Essential packages installed");
  if (job.status !== "running") return;

  // Step 3: Install Docker
  updateStep(job, 3, "running");
  const dockerCheck = await execRemote(
    conn,
    'command -v docker && echo "EXISTS" || echo "MISSING"',
  ).catch(() => "MISSING");
  if (dockerCheck.includes("MISSING")) {
    await execRemote(
      conn,
      `export DEBIAN_FRONTEND=noninteractive && \\
      install -m 0755 -d /etc/apt/keyrings && \\
      . /etc/os-release && \\
      curl -fsSL https://download.docker.com/linux/$ID/gpg -o /etc/apt/keyrings/docker.asc && \\
      chmod a+r /etc/apt/keyrings/docker.asc && \\
      echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/$ID $(. /etc/os-release && echo $VERSION_CODENAME) stable" | tee /etc/apt/sources.list.d/docker.list > /dev/null && \\
      apt-get update -y && \\
      apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin && \\
      systemctl start docker && \\
      systemctl enable docker`,
      { timeout: 600000 },
    );
    updateStep(job, 3, "done", "Docker installed and started");
  } else {
    updateStep(job, 3, "done", "Docker already installed");
  }
  if (job.status !== "running") return;

  // Step 4: Install Node.js 22 + pnpm + PM2
  updateStep(job, 4, "running");
  const nodeCheck = await execRemote(
    conn,
    'node --version 2>/dev/null || echo "MISSING"',
  ).catch(() => "MISSING");
  const nodeMajor = nodeCheck.match(/v(\d+)/)?.[1];
  if (!nodeMajor || parseInt(nodeMajor) < 22) {
    await execRemote(
      conn,
      `curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && \\
      apt-get install -y nodejs`,
      { timeout: 300000 },
    );
  }
  await execRemote(conn, "npm install -g pnpm@9 pm2", { timeout: 120000 });
  const versions = await execRemote(
    conn,
    'echo "node=$(node --version) pnpm=$(pnpm --version) pm2=$(pm2 --version)"',
  );
  updateStep(job, 4, "done", versions.trim());
  if (job.status !== "running") return;

  // Step 5: Configure Firewall
  updateStep(job, 5, "running");
  // Get the API server's IP (the SSH client IP as seen from the VPS)
  const apiIp = await execRemote(conn, "echo $SSH_CLIENT | awk '{print $1}'");
  const apiIpClean = apiIp.trim();
  await execRemote(
    conn,
    `ufw --force reset && \\
    ufw default deny incoming && \\
    ufw default allow outgoing && \\
    ufw allow 22/tcp && \\
    ufw allow 6702/tcp && \\
    ${apiIpClean ? `ufw allow from ${apiIpClean} to any port 4000 && ` : ""}\\
    ufw allow 18790:18850/tcp && \\
    ufw --force enable`,
  );
  updateStep(
    job,
    5,
    "done",
    `Firewall configured. Ports 4000 (agent), 6702 (API) allowed.`,
  );
  if (job.status !== "running") return;

  // Step 6: Clone Repo
  updateStep(job, 6, "running");
  const repoExists = await execRemote(
    conn,
    'test -d /opt/spawnclaw/.git && echo "EXISTS" || echo "MISSING"',
  ).catch(() => "MISSING");
  const DEFAULT_REPO_URL = "https://github.com/jsonpreet/spawnclaw.git";
  const gitUrl = repoUrl || DEFAULT_REPO_URL;

  if (repoExists.includes("MISSING")) {
    await execRemote(
      conn,
      `rm -rf /opt/spawnclaw && git clone ${gitUrl} /opt/spawnclaw`,
      { timeout: 300000 },
    );
    updateStep(job, 6, "done", "Repository cloned to /opt/spawnclaw");
  } else {
    // Ensure remote URL is updated with token if provided
    if (gitUrl.includes("@")) {
      await execRemote(
        conn,
        `cd /opt/spawnclaw && git remote set-url origin ${gitUrl}`,
        { timeout: 30000 },
      );
    }
    await execRemote(conn, "cd /opt/spawnclaw && git checkout . && git pull", {
      timeout: 120000,
    });
    updateStep(job, 6, "done", "Repository updated (git pull)");
  }
  if (job.status !== "running") return;

  // Step 7: Build Docker Image
  updateStep(job, 7, "running");
  await execRemote(
    conn,
    "cd /opt/spawnclaw/docker-runtime && docker build -t spawnclaw-runtime .",
    { timeout: 900000 },
  );
  updateStep(job, 7, "done", 'Docker image "spawnclaw-runtime" built');
  if (job.status !== "running") return;

  // Step 8: Setup spawn-agent
  updateStep(job, 8, "running");
  // Write .env file for spawn-agent
  const envContent = `SPAWNCLAW_SECRET=${providerSecret}
PORT=4000
GATEWAY_PORT_START=18790
GATEWAY_PORT_END=18850
PUBLIC_HOST=${host}`;
  await execRemote(
    conn,
    `cat > /opt/spawnclaw/spawn-agent/.env << 'ENVEOF'
${envContent}
ENVEOF`,
  );
  await execRemote(conn, "cd /opt/spawnclaw/spawn-agent && npm install", {
    timeout: 120000,
  });
  updateStep(
    job,
    8,
    "done",
    "spawn-agent configured with .env and dependencies installed",
  );
  if (job.status !== "running") return;

  // Step 9: Start spawn-agent with PM2
  updateStep(job, 9, "running");
  // Stop existing if running
  await execRemote(conn, "pm2 delete spawn-agent 2>/dev/null || true");
  await execRemote(
    conn,
    "cd /opt/spawnclaw/spawn-agent && pm2 start index.js --name spawn-agent",
  );
  await execRemote(conn, "pm2 save");
  // Setup PM2 startup (auto-restart on reboot)
  await execRemote(
    conn,
    "env PATH=$PATH:/usr/bin pm2 startup systemd -u root --hp /root 2>/dev/null || true",
  );
  updateStep(job, 9, "done", "spawn-agent started with PM2");
  if (job.status !== "running") return;

  // Step 10: Health Check
  updateStep(job, 10, "running");
  // Wait a few seconds for spawn-agent to start
  await execRemote(conn, "sleep 3");
  let healthOk = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const healthResult = await execRemote(
        conn,
        "curl -sf http://localhost:4000/health",
        { timeout: 10000 },
      );
      if (healthResult.includes("ok")) {
        healthOk = true;
        break;
      }
    } catch {
      await execRemote(conn, "sleep 2");
    }
  }
  if (!healthOk) {
    throw new Error(
      "spawn-agent health check failed after 5 attempts. Check PM2 logs: pm2 logs spawn-agent",
    );
  }
  updateStep(job, 10, "done", "spawn-agent health check passed");

  // Step 11: Done
  updateStep(
    job,
    11,
    "done",
    `VPS provisioned successfully. spawn-agent running on ${host}:4000`,
  );
  job.status = "completed";
  conn.end();
}
