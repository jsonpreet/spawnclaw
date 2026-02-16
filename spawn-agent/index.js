import "dotenv/config";
import express from "express";
import { exec } from "child_process";
import { promisify } from "util";
import { fileURLToPath } from "url";
import path from "path";
import net from "net";

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

const SECRET = process.env.SPAWNCLAW_SECRET;
const PORT = process.env.PORT || 4000;
const PUBLIC_HOST = process.env.PUBLIC_HOST || "0.0.0.0";
const GATEWAY_PORT_START = parseInt(process.env.GATEWAY_PORT_START) || 18790;
const GATEWAY_PORT_END = parseInt(process.env.GATEWAY_PORT_END) || 18850;

if (!SECRET) {
  console.error("ERROR: SPAWNCLAW_SECRET environment variable is required");
  process.exit(1);
}

// Port allocator - tracks used ports and assigns unique ones per instance
const usedPorts = new Map(); // instanceId -> port

async function isHostPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.listen(port, "0.0.0.0");
  });
}

async function allocatePort(instanceId) {
  for (let port = GATEWAY_PORT_START; port <= GATEWAY_PORT_END; port++) {
    if ([...usedPorts.values()].includes(port)) continue;
    if (await isHostPortAvailable(port)) {
      // Reserve synchronously to avoid two concurrent spawns selecting the same port.
      if ([...usedPorts.values()].includes(port)) continue;
      usedPorts.set(instanceId, port);
      return port;
    }
  }
  throw new Error(
    `No available ports in range ${GATEWAY_PORT_START}-${GATEWAY_PORT_END}`,
  );
}

function releasePort(instanceId) {
  usedPorts.delete(instanceId);
}

function redactSensitive(text) {
  if (!text) return "";
  return String(text)
    .replace(
      /(-e\s+(?:TG_BOT_TOKEN|OPENROUTER_API_KEY|OPENROUTER_API_KEYS|GATEWAY_TOKEN)=)(?:'[^']*'|\S+)/g,
      "$1<redacted>",
    )
    .replace(
      /\b(TG_BOT_TOKEN|OPENROUTER_API_KEY|OPENROUTER_API_KEYS|GATEWAY_TOKEN)=('[^']*'|\S+)/g,
      "$1=<redacted>",
    );
}

function isPortConflictError(error) {
  const details =
    `${error?.message || ""}\n${error?.stderr || ""}`.toLowerCase();
  return (
    details.includes("port is already allocated") ||
    details.includes("bind for")
  );
}

// Sanitize input to prevent shell injection
function sanitizeInput(input) {
  if (typeof input !== "string") return "";
  // Only allow alphanumeric, dash, underscore for IDs
  return input.replace(/[^a-zA-Z0-9_-]/g, "");
}

// Sanitize memory value (e.g., "512m", "1g")
function sanitizeMemory(input) {
  if (typeof input !== "string") return "512m";
  // Only allow digits and m/g suffix
  const match = input.match(/^(\d+)(m|g)$/i);
  return match ? `${match[1]}${match[2].toLowerCase()}` : "512m";
}

// Sanitize CPU value (e.g., "1", "0.5", "2")
function sanitizeCpus(input) {
  if (typeof input !== "string") return "1";
  // Only allow digits and optional decimal
  const match = input.match(/^(\d+(?:\.\d+)?)$/);
  return match ? match[1] : "1";
}

// Escape shell arguments for environment variables
function escapeShellArg(arg) {
  if (arg === undefined || arg === null) return "";
  const str = String(arg);
  // Escape single quotes and wrap in single quotes
  return "'" + str.replace(/'/g, "'\\''") + "'";
}

// Validate instance ID format
function isValidInstanceId(id) {
  if (!id || typeof id !== "string") return false;
  // UUID format or simple alphanumeric with dashes
  return /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(id);
}

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || authHeader !== `Bearer ${SECRET}`) {
    return res.status(403).json({ error: "Forbidden" });
  }
  next();
}

app.post("/spawn", authenticate, async (req, res) => {
  try {
    const {
      instanceId,
      tgToken,
      memory = "512m",
      cpus = "1",
      openrouterApiKeys, // Comma-separated keys for rotation
      openrouterApiKey, // Single key fallback
      model = "openrouter/auto", // Default to cheapest model
      whatsappPhone,
      installDaemon = "false",
      gatewayToken,
      telegramAllowAll,
    } = req.body;

    if (!instanceId) {
      return res.status(400).json({ error: "instanceId is required" });
    }

    // Validate and sanitize instanceId to prevent shell injection
    if (!isValidInstanceId(instanceId)) {
      return res.status(400).json({
        error:
          "Invalid instanceId format. Use alphanumeric characters, dashes, and underscores only.",
      });
    }

    const safeInstanceId = sanitizeInput(instanceId);
    const safeMemory = sanitizeMemory(memory);
    const safeCpus = sanitizeCpus(cpus);

    // Build environment variables safely
    const baseEnvVars = [];

    if (tgToken) baseEnvVars.push(`-e TG_BOT_TOKEN=${escapeShellArg(tgToken)}`);

    // OpenRouter API key(s) - support rotation via comma-separated keys
    if (openrouterApiKeys) {
      baseEnvVars.push(
        `-e OPENROUTER_API_KEYS=${escapeShellArg(openrouterApiKeys)}`,
      );
    } else if (openrouterApiKey) {
      baseEnvVars.push(
        `-e OPENROUTER_API_KEY=${escapeShellArg(openrouterApiKey)}`,
      );
    }

    // Model is read from config file, not passed as env var
    // This allows model changes via API to take effect on restart
    // baseEnvVars.push(`-e OPENROUTER_MODEL=${escapeShellArg(model)}`);
    if (whatsappPhone)
      baseEnvVars.push(`-e WHATSAPP_PHONE=${escapeShellArg(whatsappPhone)}`);
    baseEnvVars.push(`-e INSTALL_DAEMON=${escapeShellArg(installDaemon)}`);
    if (gatewayToken)
      baseEnvVars.push(`-e GATEWAY_TOKEN=${escapeShellArg(gatewayToken)}`);
    if (telegramAllowAll)
      baseEnvVars.push(
        `-e TELEGRAM_ALLOW_ALL=${escapeShellArg(telegramAllowAll)}`,
      );

    const totalPortCount = GATEWAY_PORT_END - GATEWAY_PORT_START + 1;
    let lastError = null;

    for (let attempt = 1; attempt <= totalPortCount; attempt++) {
      let assignedPort;
      try {
        // Reserve a currently free host port for this spawn attempt.
        assignedPort = await allocatePort(safeInstanceId);
      } catch (err) {
        lastError = err;
        break;
      }
      const envVars = [...baseEnvVars, `-e GATEWAY_PORT=${assignedPort}`];

      // Map host port directly to the same container port (1:1 mapping)
      // Add DNS servers to fix network connectivity issues on some VPS providers
      // Enable unlimited swap to prevent OOM kills on tight memory (1GB VPS)
      const dockerCmd = `docker run -d --name ${safeInstanceId} \
        --restart unless-stopped \
        --label spawnclaw=instance \
        --memory=${safeMemory} --memory-swap=-1 --cpus=${safeCpus} \
        --dns 8.8.8.8 --dns 8.8.4.4 \
        -p ${assignedPort}:${assignedPort} \
        ${envVars.join(" ")} \
        spawnclaw-runtime`;

      console.log(
        `Spawning instance ${safeInstanceId} on port ${assignedPort} (attempt ${attempt}/${totalPortCount})`,
      );

      try {
        const { stdout, stderr } = await execAsync(dockerCmd);

        if (stderr) {
          console.error("Docker stderr:", redactSensitive(stderr));
        }

        const containerId = stdout.trim();
        console.log(`Instance ${safeInstanceId} -> port ${assignedPort}`);

        // Wait for OpenClaw to initialize and set the model in config
        await new Promise((resolve) => setTimeout(resolve, 5000));

        try {
          // Read current config or create default
          const configPath = "/home/claw/.openclaw/openclaw.json";
          const { stdout: configCheck } = await execAsync(
            `docker exec ${safeInstanceId} test -f ${configPath} && echo "EXISTS" || echo "NOT_EXISTS"`,
          );

          if (
            configCheck.trim() === "NOT_EXISTS" &&
            model &&
            model !== "openrouter/auto"
          ) {
            // Create initial config with the specified model
            const initialConfig = {
              agents: {
                defaults: {
                  model: {
                    primary: model,
                  },
                },
              },
            };
            const base64Content = Buffer.from(
              JSON.stringify(initialConfig, null, 2),
            ).toString("base64");
            await execAsync(
              `docker exec ${safeInstanceId} bash -c "mkdir -p /home/claw/.openclaw && echo '${base64Content}' | base64 -d > ${configPath}"`,
              { timeout: 10000 },
            );
            console.log(
              `Initial model set to ${model} for instance ${safeInstanceId}`,
            );
          }
        } catch (configError) {
          console.warn(
            `Could not set initial model config: ${configError.message}`,
          );
        }

        return res.json({
          status: "running",
          instanceId: safeInstanceId,
          containerId,
          gatewayPort: String(assignedPort),
          gatewayEndpoint: `ws://${PUBLIC_HOST}:${assignedPort}`,
        });
      } catch (error) {
        releasePort(safeInstanceId);
        lastError = error;

        if (isPortConflictError(error)) {
          console.warn(
            `Port ${assignedPort} is already allocated while spawning ${safeInstanceId}; retrying with next available port`,
          );
          continue;
        }

        const safeMessage = redactSensitive(
          error?.stderr || error?.message || "Failed to spawn instance",
        );
        console.error("Spawn error:", safeMessage);
        return res.status(500).json({ error: safeMessage });
      }
    }

    const fallbackMessage = `No available ports in range ${GATEWAY_PORT_START}-${GATEWAY_PORT_END}`;
    console.error(
      "Spawn failed: no free port found",
      redactSensitive(lastError?.message || ""),
    );
    return res.status(500).json({ error: fallbackMessage });
  } catch (error) {
    const safeMessage = redactSensitive(
      error?.message || "Failed to spawn instance",
    );
    console.error("Spawn error:", safeMessage);
    res.status(500).json({ error: safeMessage });
  }
});

app.post("/stop", authenticate, async (req, res) => {
  try {
    const { instanceId } = req.body;

    if (!instanceId) {
      return res.status(400).json({ error: "instanceId is required" });
    }

    if (!isValidInstanceId(instanceId)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    const safeId = sanitizeInput(instanceId);

    await execAsync(`docker stop ${safeId}`);
    await execAsync(`docker rm ${safeId}`);
    releasePort(safeId);

    res.json({ status: "stopped", instanceId: safeId });
  } catch (error) {
    console.error("Stop error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.get("/status/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    const safeId = sanitizeInput(id);

    const { stdout } = await execAsync(
      `docker inspect --format='{{.State.Status}}' ${safeId}`,
    );

    const status = stdout.trim();

    res.json({ instanceId: safeId, status });
  } catch (error) {
    if (error.message.includes("No such object")) {
      return res
        .status(404)
        .json({ error: "Instance not found", instanceId: req.params.id });
    }
    console.error("Status error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// ===== TELEGRAM PAIRING ENDPOINTS =====

// List pending Telegram pairing requests
app.get("/pairing/telegram/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    const safeId = sanitizeInput(id);

    // Check if container exists and is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    const { stdout } = await execAsync(
      `docker exec ${safeId} openclaw pairing list telegram --json`,
    );

    const result = JSON.parse(stdout);
    res.json(result);
  } catch (error) {
    console.error("Telegram pairing list error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Approve a Telegram pairing request
app.post("/pairing/telegram/:id/approve", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { code, notify } = req.body;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    if (!code || typeof code !== "string") {
      return res.status(400).json({ error: "Pairing code is required" });
    }

    const safeId = sanitizeInput(id);
    const safeCode = escapeShellArg(code.trim().toUpperCase());
    const notifyFlag = notify ? "--notify" : "";

    const { stdout } = await execAsync(
      `docker exec ${safeId} openclaw pairing approve telegram ${safeCode} ${notifyFlag}`,
      { timeout: 10000 },
    );

    res.json({ success: true, message: stdout.trim() });
  } catch (error) {
    console.error("Telegram pairing approve error:", error.message);

    if (error.message.includes("No pending pairing request")) {
      return res
        .status(404)
        .json({ error: "Pairing code not found or already approved" });
    }

    res.status(500).json({ error: error.message });
  }
});

// ===== WHATSAPP QR CODE ENDPOINTS =====

// Generate WhatsApp QR code
app.post("/whatsapp/qr/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { force } = req.body;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    const safeId = sanitizeInput(id);

    // Check if container is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    // Check if openclaw is installed
    try {
      await execAsync(`docker exec ${safeId} which openclaw`, {
        timeout: 5000,
      });
    } catch (err) {
      return res.status(500).json({
        error:
          "OpenClaw CLI not found in container. WhatsApp login requires OpenClaw to be installed.",
        details: "Please ensure the container was provisioned correctly.",
      });
    }

    // Start WhatsApp QR login via openclaw CLI command
    // This uses the built-in whatsapp_login tool which is more reliable
    try {
      const forceFlag = force ? "--force" : "";
      const { stdout, stderr } = await execAsync(
        `docker exec ${safeId} timeout 30 openclaw whatsapp login --qr ${forceFlag} 2>&1 || echo "WHATSAPP_LOGIN_EXIT_CODE:$?"`,
        { timeout: 35000 },
      );

      // Check if WhatsApp is already connected
      if (
        stdout.includes("already linked") ||
        stdout.includes("already connected")
      ) {
        // Extract phone number if available
        const phoneMatch = stdout.match(/\+?[\d\s-]{10,}/);
        const phone = phoneMatch ? phoneMatch[0].trim() : "unknown";
        return res.json({
          qrDataUrl: null,
          message: `WhatsApp is already connected (${phone}). Use "Force Reconnect" if you want to link a different device.`,
          hasQr: false,
          alreadyConnected: true,
        });
      }

      // Check for QR code in output (base64 image data)
      const qrMatch = stdout.match(/data:image\/png;base64,[A-Za-z0-9+/=]+/);
      if (qrMatch) {
        return res.json({
          qrDataUrl: qrMatch[0],
          message:
            "Scan this QR code in WhatsApp → Settings → Linked Devices → Link a Device",
          hasQr: true,
        });
      }

      // Check for common errors
      if (stderr && stderr.includes("error")) {
        console.error("WhatsApp login stderr:", stderr);
      }

      // Check for "unknown command" error
      if (
        stdout.includes("unknown command") ||
        stdout.includes("Unknown command")
      ) {
        return res.status(500).json({
          error: "WhatsApp CLI not available",
          details:
            "The openclaw CLI doesn't have WhatsApp support yet. To use WhatsApp, you need to manually configure it.",
          instructions: [
            "1. SSH into your server",
            "2. Run: docker exec -it <instance-id> bash",
            "3. Set WHATSAPP_PHONE in your instance config",
            "4. WhatsApp will use the phone number for pairing",
          ],
          hasQr: false,
        });
      }

      // If we get here, something went wrong but we didn't get a clear error
      console.log("WhatsApp login output:", stdout);
      return res.status(500).json({
        error: "Failed to generate QR code",
        details:
          "The WhatsApp login process did not return a QR code. Please try again or check the container logs.",
        output: stdout.slice(0, 500),
      });
    } catch (execError) {
      // Handle timeout or execution errors
      if (execError.message.includes("timeout") || execError.killed) {
        return res.status(504).json({
          error: "WhatsApp QR generation timed out",
          details:
            "The QR code generation took too long. WhatsApp servers might be slow. Please try again.",
        });
      }

      // Handle specific error cases
      const errorMsg = execError.message || String(execError);

      if (
        errorMsg.includes("Cannot find module") ||
        errorMsg.includes("ENOENT")
      ) {
        return res.status(500).json({
          error: "OpenClaw modules not found",
          details:
            "The WhatsApp login module is missing. Please reinstall OpenClaw in the container.",
        });
      }

      console.error("WhatsApp QR execution error:", execError);
      return res.status(500).json({
        error: "Failed to generate WhatsApp QR code",
        details: errorMsg,
      });
    }
  } catch (error) {
    console.error("WhatsApp QR generation error:", error.message);
    res.status(500).json({
      error: "WhatsApp QR generation failed",
      details: error.message,
    });
  }
});

// Check WhatsApp connection status
// Uses openclaw CLI when possible; falls back to safe default if internal modules are missing
app.get("/whatsapp/status/:id", authenticate, async (req, res) => {
  const safeDefault = {
    connected: false,
    phoneNumber: null,
    jid: null,
  };

  try {
    const { id } = req.params;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    const safeId = sanitizeInput(id);

    // Try openclaw CLI first (if it supports a status/output we can parse)
    try {
      const { stdout: doctorOut } = await execAsync(
        `docker exec ${safeId} openclaw doctor --json 2>/dev/null || true`,
        { timeout: 5000 },
      );
      if (doctorOut && doctorOut.trim()) {
        const doctor = JSON.parse(doctorOut.trim());
        if (doctor.whatsapp) {
          return res.json({
            connected: Boolean(doctor.whatsapp.connected),
            phoneNumber: doctor.whatsapp.phoneNumber || null,
            jid: doctor.whatsapp.jid || null,
          });
        }
      }
    } catch {
      // ignore, try next method
    }

    // Try internal OpenClaw modules (path varies by install)
    const nodePaths = [
      "/home/claw/.npm-global/lib/node_modules/openclaw",
      "/usr/local/lib/node_modules/openclaw",
    ];
    for (const base of nodePaths) {
      try {
        const { stdout } = await execAsync(
          `docker exec ${safeId} node -e "
            const path = require('path');
            const base = '${base.replace(/'/g, "'\"'\"'")}';
            const sessionPath = path.join(base, 'dist/web/session.js');
            const accountsPath = path.join(base, 'dist/web/accounts.js');
            const configPath = path.join(base, 'dist/config/config.js');
            const fs = require('fs');
            if (!fs.existsSync(sessionPath)) throw new Error('MODULE_NOT_FOUND');
            const { webAuthExists, readWebSelfId } = require(sessionPath);
            const { resolveWhatsAppAccount } = require(accountsPath);
            const { loadConfig } = require(configPath);
            (async () => {
              const cfg = loadConfig();
              const account = resolveWhatsAppAccount({ cfg });
              const exists = await webAuthExists(account.authDir);
              const selfId = readWebSelfId(account.authDir);
              console.log(JSON.stringify({
                connected: exists,
                phoneNumber: selfId.e164 || null,
                jid: selfId.jid || null
              }));
            })();
          "`,
          { timeout: 5000 },
        );
        const result = JSON.parse(stdout.trim());
        return res.json(result);
      } catch (err) {
        if (!err.message?.includes("MODULE_NOT_FOUND")) {
          console.error("WhatsApp status (path " + base + "):", err.message);
        }
        continue;
      }
    }

    // Fallback: return safe default so UI doesn't break; user can still use Generate QR
    res.json(safeDefault);
  } catch (error) {
    console.error("WhatsApp status check error:", error.message);
    res.status(500).json({
      error: error.message,
      ...safeDefault,
    });
  }
});

app.get("/logs/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }
    const safeId = sanitizeInput(id);
    const { stdout } = await execAsync(`docker logs --tail 100 ${safeId}`);
    res.json({ instanceId: safeId, logs: stdout });
  } catch (error) {
    if (error.message.includes("No such container")) {
      return res
        .status(404)
        .json({ error: "Instance not found", instanceId: req.params.id });
    }
    console.error("Logs error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// ===== ANALYTICS ENDPOINTS =====

// Get analytics for a specific instance
app.get("/analytics/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    const safeId = sanitizeInput(id);

    // Check if container exists
    try {
      await execAsync(`docker inspect ${safeId}`);
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    // Get logs and parse for analytics
    const { stdout: logs } = await execAsync(
      `docker logs --tail 1000 ${safeId}`,
    );

    // Parse logs for message counts, tool usage, etc.
    const analytics = parseLogsForAnalytics(logs);

    res.json({
      instanceId: safeId,
      analytics,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Analytics error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Get analytics summary for all instances
app.get("/analytics/summary/all", authenticate, async (req, res) => {
  try {
    let instanceIds = [];
    try {
      const { stdout } = await execAsync(
        `docker ps -a --format "{{.Names}}" | grep -E '^[a-z0-9-]{25,}$'`,
      );
      instanceIds = stdout
        .trim()
        .split("\n")
        .filter((id) => id && isValidInstanceId(id));
    } catch (dockerErr) {
      console.warn("Docker not accessible:", dockerErr.message);
    }

    const summaries = await Promise.all(
      instanceIds.map(async (id) => {
        try {
          const { stdout: logs } = await execAsync(
            `docker logs --tail 1000 ${id}`,
          );
          const analytics = parseLogsForAnalytics(logs);
          return {
            instanceId: id,
            ...analytics,
          };
        } catch {
          return {
            instanceId: id,
            messageCount: 0,
            errorCount: 0,
            toolUsage: {},
          };
        }
      }),
    );

    const totalMessages = summaries.reduce((sum, s) => sum + s.messageCount, 0);
    const totalErrors = summaries.reduce((sum, s) => sum + s.errorCount, 0);

    res.json({
      totalInstances: instanceIds.length,
      totalMessages,
      totalErrors,
      instances: summaries,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Analytics summary error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Helper function to parse logs for analytics
function parseLogsForAnalytics(logs) {
  const lines = logs.split("\n");

  let messageCount = 0;
  let errorCount = 0;
  let toolUsage = {};
  let channelActivity = {};
  let dailyActivity = {};

  lines.forEach((line) => {
    // Count messages (look for common log patterns)
    if (
      line.includes("Received message") ||
      line.includes("Processing message") ||
      line.includes("telegram") ||
      line.includes("whatsapp")
    ) {
      messageCount++;

      // Extract channel
      const channelMatch = line.match(/(telegram|whatsapp|discord|slack)/i);
      if (channelMatch) {
        const channel = channelMatch[1].toLowerCase();
        channelActivity[channel] = (channelActivity[channel] || 0) + 1;
      }

      // Extract date
      const dateMatch = line.match(/\d{4}-\d{2}-\d{2}/);
      if (dateMatch) {
        const date = dateMatch[0];
        dailyActivity[date] = (dailyActivity[date] || 0) + 1;
      }
    }

    // Count errors
    if (
      line.includes("ERROR") ||
      line.includes("Error:") ||
      line.includes("failed")
    ) {
      errorCount++;
    }

    // Count tool usage
    const toolMatch = line.match(/tool[_\s]?call[:\s]+([a-z_]+)/i);
    if (toolMatch) {
      const tool = toolMatch[1];
      toolUsage[tool] = (toolUsage[tool] || 0) + 1;
    }
  });

  // Convert daily activity to array
  const activityByDay = Object.entries(dailyActivity)
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-7); // Last 7 days

  return {
    messageCount,
    errorCount,
    toolUsage,
    channelActivity,
    activityByDay,
    successRate:
      messageCount > 0
        ? (((messageCount - errorCount) / messageCount) * 100).toFixed(2)
        : 100,
  };
}

app.post("/restart-instance/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }
    const safeId = sanitizeInput(id);
    await execAsync(`docker restart ${safeId}`);
    res.json({ status: "restarted", instanceId: safeId });
  } catch (error) {
    if (error.message.includes("No such container")) {
      return res
        .status(404)
        .json({ error: "Instance not found", instanceId: req.params.id });
    }
    console.error("Restart error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.get("/metrics", authenticate, async (req, res) => {
  try {
    // CPU usage
    let cpuUsage = 0;
    let cpuCores = 1;
    try {
      const { stdout: cpuCountOut } = await execAsync(
        "grep -c ^processor /proc/cpuinfo 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 1",
      );
      cpuCores = parseInt(cpuCountOut.trim()) || 1;
      const { stdout: topOut } = await execAsync(
        "top -bn1 2>/dev/null | grep 'Cpu(s)' | awk '{print $2}' || echo 0",
      );
      cpuUsage = parseFloat(topOut.trim()) || 0;
    } catch {
      cpuUsage = 0;
    }

    // Memory usage
    let memUsedMb = 0,
      memTotalMb = 0;
    try {
      const { stdout: memOut } = await execAsync(
        "free -m 2>/dev/null | awk '/^Mem:/{print $2,$3}' || echo '0 0'",
      );
      const [total, used] = memOut.trim().split(/\s+/).map(Number);
      memTotalMb = total || 0;
      memUsedMb = used || 0;
    } catch {}

    // Disk usage
    let diskUsedGb = 0,
      diskTotalGb = 0;
    try {
      const { stdout: diskOut } = await execAsync(
        "df -BG / 2>/dev/null | awk 'NR==2{print $2,$3}' || echo '0G 0G'",
      );
      const parts = diskOut.trim().replace(/G/g, "").split(/\s+/).map(Number);
      diskTotalGb = parts[0] || 0;
      diskUsedGb = parts[1] || 0;
    } catch {}

    // Docker containers
    let running = 0,
      stopped = 0,
      total = 0;
    try {
      const { stdout: psOut } = await execAsync(
        "docker ps -a --format '{{.State}}' 2>/dev/null || echo ''",
      );
      const states = psOut.trim().split("\n").filter(Boolean);
      total = states.length;
      running = states.filter((s) => s === "running").length;
      stopped = total - running;
    } catch {}

    // Uptime
    let uptimeSeconds = 0;
    try {
      const { stdout: upOut } = await execAsync(
        "awk '{print int($1)}' /proc/uptime 2>/dev/null || echo 0",
      );
      uptimeSeconds = parseInt(upOut.trim()) || 0;
    } catch {}

    res.json({
      cpu: { usage_percent: cpuUsage, cores: cpuCores },
      memory: {
        used_mb: memUsedMb,
        total_mb: memTotalMb,
        usage_percent:
          memTotalMb > 0 ? Math.round((memUsedMb / memTotalMb) * 1000) / 10 : 0,
      },
      disk: {
        used_gb: diskUsedGb,
        total_gb: diskTotalGb,
        usage_percent:
          diskTotalGb > 0
            ? Math.round((diskUsedGb / diskTotalGb) * 1000) / 10
            : 0,
      },
      containers: { running, stopped, total },
      uptime_seconds: uptimeSeconds,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Metrics error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Restart spawn-agent (PM2 will auto-restart the process)
app.post("/restart", authenticate, (req, res) => {
  console.log("Restart requested via API");
  res.json({
    status: "restarting",
    message: "Spawn agent will restart in 1 second",
  });
  setTimeout(() => process.exit(0), 1000);
});

// Reinstall: git pull + npm install in spawn-agent dir, then restart
app.post("/reinstall", authenticate, async (req, res) => {
  try {
    console.log("Reinstall requested via API");
    // Find the repo root (parent of spawn-agent)
    const repoRoot = path.resolve(__dirname, "..");
    const { stdout: pullOut } = await execAsync(`cd ${repoRoot} && git pull`, {
      timeout: 60000,
    });
    const { stdout: installOut } = await execAsync(
      `cd ${__dirname} && npm install`,
      { timeout: 120000 },
    );
    // Rebuild Docker image to ensure latest entrypoint.sh and dependencies
    const { stdout: buildOut } = await execAsync(
      `cd ${repoRoot}/docker-runtime && docker build -t spawnclaw-runtime .`,
      { timeout: 300000 },
    );

    // Restart Main API to pick up any code changes there too
    // We don't await this to prevent timeout, or catch error if it fails
    execAsync("pm2 restart spawnclaw-api", { cwd: repoRoot }).catch((err) =>
      console.error("Main API restart failed:", err.message),
    );

    res.json({
      status: "reinstalled",
      pull: pullOut.trim(),
      install: installOut.trim().slice(-300),
      build: buildOut.trim().slice(-300),
      message: "System updated. API and Agent are restarting...",
    });
    // Restart after sending response
    setTimeout(() => process.exit(0), 1000);
  } catch (error) {
    console.error("Reinstall error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Clean reinstall: Stop all containers, git pull, npm install, rebuild docker, restart
app.post("/reinstall/clean", authenticate, async (req, res) => {
  const { stopContainers = false } = req.body || {};

  try {
    console.log(
      `Clean reinstall requested via API (stopContainers: ${stopContainers})`,
    );
    const repoRoot = path.resolve(__dirname, "..");

    // Step 1: Stop all running containers if requested
    if (stopContainers) {
      console.log("Stopping all running containers...");
      try {
        const { stdout: containers } = await execAsync(
          `docker ps -q --filter "name=spawnclaw"`,
          { timeout: 30000 },
        );
        if (containers.trim()) {
          await execAsync(`docker stop ${containers.trim()}`, {
            timeout: 60000,
          });
          console.log("All containers stopped");
        }
      } catch (containerErr) {
        console.error(
          "Warning: Failed to stop some containers:",
          containerErr.message,
        );
        // Continue anyway - we don't want to block the reinstall
      }
    }

    // Step 2: Git pull
    console.log("Pulling latest code...");
    const { stdout: pullOut } = await execAsync(`cd ${repoRoot} && git pull`, {
      timeout: 60000,
    });

    // Step 3: NPM install
    console.log("Installing dependencies...");
    const { stdout: installOut } = await execAsync(
      `cd ${__dirname} && npm install`,
      { timeout: 120000 },
    );

    // Step 4: Rebuild Docker image
    console.log("Rebuilding Docker image...");
    const { stdout: buildOut } = await execAsync(
      `cd ${repoRoot}/docker-runtime && docker build -t spawnclaw-runtime .`,
      { timeout: 300000 },
    );

    // Step 5: Restart Main API
    execAsync("pm2 restart spawnclaw-api", { cwd: repoRoot }).catch((err) =>
      console.error("Main API restart failed:", err.message),
    );

    res.json({
      status: "reinstalled",
      clean: true,
      containersStopped: stopContainers,
      pull: pullOut.trim(),
      install: installOut.trim().slice(-300),
      build: buildOut.trim().slice(-300),
      message: stopContainers
        ? "Clean reinstall complete. All containers stopped, code updated, services restarting..."
        : "Reinstall complete. Code updated, services restarting (containers preserved)...",
    });

    // Restart after sending response
    setTimeout(() => process.exit(0), 1000);
  } catch (error) {
    console.error("Clean reinstall error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Purge: Remove all containers and clean up Docker resources
app.post("/admin/purge", authenticate, async (req, res) => {
  const {
    removeContainers = true,
    removeImages = false,
    pruneVolumes = false,
    force = false,
  } = req.body || {};

  try {
    console.log("Purge requested:", {
      removeContainers,
      removeImages,
      pruneVolumes,
      force,
    });
    const results = [];

    // Step 1: Stop and remove all containers
    if (removeContainers) {
      try {
        // Get all containers (running and stopped)
        const { stdout: allContainers } = await execAsync(
          `docker ps -aq --filter "name=spawnclaw"`,
          { timeout: 30000 },
        );

        if (allContainers.trim()) {
          // Stop running ones first
          try {
            await execAsync(`docker stop ${allContainers.trim()}`, {
              timeout: 60000,
            });
            results.push("Stopped all running containers");
          } catch (e) {
            // Some might already be stopped
          }

          // Remove all containers
          const forceFlag = force ? "-f" : "";
          await execAsync(`docker rm ${forceFlag} ${allContainers.trim()}`, {
            timeout: 60000,
          });
          results.push(
            `Removed ${allContainers.trim().split("\n").length} containers`,
          );
        } else {
          results.push("No containers found to remove");
        }
      } catch (err) {
        results.push(`Container cleanup warning: ${err.message}`);
      }
    }

    // Step 2: Remove images if requested
    if (removeImages) {
      try {
        // Remove dangling images
        await execAsync(`docker image prune -f`, { timeout: 60000 });
        results.push("Pruned dangling images");

        // Optionally remove spawnclaw-runtime image
        try {
          await execAsync(`docker rmi spawnclaw-runtime`, { timeout: 30000 });
          results.push("Removed spawnclaw-runtime image");
        } catch (e) {
          // Image might not exist
        }
      } catch (err) {
        results.push(`Image cleanup warning: ${err.message}`);
      }
    }

    // Step 3: Prune volumes if requested
    if (pruneVolumes) {
      try {
        await execAsync(`docker volume prune -f`, { timeout: 30000 });
        results.push("Pruned unused volumes");
      } catch (err) {
        results.push(`Volume cleanup warning: ${err.message}`);
      }
    }

    // Step 4: Clear build cache
    try {
      await execAsync(`docker builder prune -f`, { timeout: 30000 });
      results.push("Cleared build cache");
    } catch (err) {
      results.push(`Build cache warning: ${err.message}`);
    }

    res.json({
      success: true,
      purged: true,
      options: { removeContainers, removeImages, pruneVolumes, force },
      results,
      message: "Purge operation completed",
    });
  } catch (error) {
    console.error("Purge error:", error.message);
    res.status(500).json({
      error: error.message,
      partialResults: results,
    });
  }
});

// Update: git pull at repo root, then restart API + spawn-agent via PM2
app.post("/update", authenticate, async (req, res) => {
  console.log("Update requested via API");
  const repoRoot = path.resolve(__dirname, "..");
  res.json({
    status: "updating",
    message:
      "Git pull and PM2 restart started. Server will restart in a few seconds.",
  });
  setTimeout(async () => {
    try {
      const { stdout: pullOut } = await execAsync(
        `cd ${repoRoot} && git pull`,
        {
          timeout: 60000,
        },
      );
      console.log("Git pull:", pullOut.trim());
      await execAsync("pm2 restart spawnclaw-api spawn-agent", {
        timeout: 15000,
        cwd: repoRoot,
      });
      console.log("PM2 restart completed");
    } catch (err) {
      console.error("Update error:", err.message);
    }
  }, 500);
});

// Clear Docker build cache
app.post("/admin/docker-cache/clear", authenticate, async (req, res) => {
  console.log("Docker build cache clear requested");
  try {
    const { stdout } = await execAsync("docker builder prune -f", {
      timeout: 30000,
    });
    console.log("Docker build cache cleared:", stdout.trim());
    res.json({
      success: true,
      message: "Docker build cache cleared successfully",
      output: stdout.trim(),
    });
  } catch (error) {
    console.error("Failed to clear Docker cache:", error.message);
    res.status(500).json({
      success: false,
      error: `Failed to clear cache: ${error.message}`,
    });
  }
});

// Prune dangling Docker images
app.post("/admin/docker-images/prune", authenticate, async (req, res) => {
  console.log("Docker image prune requested");
  try {
    const { stdout } = await execAsync("docker image prune -f", {
      timeout: 60000,
    });
    console.log("Docker images pruned:", stdout.trim());
    res.json({
      success: true,
      message: "Dangling images pruned successfully",
      output: stdout.trim(),
    });
  } catch (error) {
    console.error("Failed to prune images:", error.message);
    res.status(500).json({
      success: false,
      error: `Failed to prune images: ${error.message}`,
    });
  }
});

// Reconfigure Telegram bot
app.post(
  "/instances/:id/telegram/reconfigure",
  authenticate,
  async (req, res) => {
    try {
      const { id } = req.params;
      const { botToken, dmPolicy, groupPolicy, allowFrom } = req.body;

      if (!isValidInstanceId(id)) {
        return res.status(400).json({ error: "Invalid instanceId format" });
      }

      const safeId = sanitizeInput(id);

      // Check if container exists and is running
      try {
        const { stdout: statusCheck } = await execAsync(
          `docker inspect --format='{{.State.Status}}' ${safeId}`,
        );
        if (statusCheck.trim() !== "running") {
          return res.status(400).json({ error: "Instance is not running" });
        }
      } catch (err) {
        return res.status(404).json({ error: "Instance not found" });
      }

      // Read current config
      const configPath = "/home/claw/.openclaw/openclaw.json";
      const { stdout: configContent } = await execAsync(
        `docker exec ${safeId} cat ${configPath} 2>&1 || echo "__FILE_NOT_FOUND__"`,
        { timeout: 10000 },
      );

      if (configContent.trim() === "__FILE_NOT_FOUND__") {
        return res.status(404).json({ error: "Config file not found" });
      }

      let config;
      try {
        config = JSON.parse(configContent);
      } catch (e) {
        return res.status(500).json({ error: "Invalid config file format" });
      }

      // Ensure channels.telegram exists
      if (!config.channels) config.channels = {};
      if (!config.channels.telegram) config.channels.telegram = {};

      // Update Telegram configuration
      const updates = [];

      if (botToken !== undefined) {
        const prevToken = config.channels.telegram.botToken;
        config.channels.telegram.botToken = botToken;
        updates.push("botToken");

        // Also update the credential file if token changed
        if (botToken && botToken !== prevToken) {
          try {
            const credDir = "/home/claw/.openclaw/credentials/telegram";
            await execAsync(`docker exec ${safeId} mkdir -p ${credDir}`, {
              timeout: 5000,
            });
            await execAsync(
              `docker exec ${safeId} bash -c "echo '${Buffer.from(botToken).toString("base64")}' | base64 -d > ${credDir}/bot-token"`,
              { timeout: 5000 },
            );
            updates.push("credentials");
          } catch (credErr) {
            console.error("Failed to update credentials:", credErr.message);
          }
        }
      }

      if (dmPolicy !== undefined) {
        config.channels.telegram.dmPolicy = dmPolicy;
        updates.push("dmPolicy");
      }

      if (groupPolicy !== undefined) {
        config.channels.telegram.groupPolicy = groupPolicy;
        updates.push("groupPolicy");
      }

      if (allowFrom !== undefined) {
        config.channels.telegram.allowFrom = allowFrom;
        updates.push("allowFrom");
      }

      // Write updated config
      const updatedConfigStr = JSON.stringify(config, null, 2);
      const base64Content = Buffer.from(updatedConfigStr).toString("base64");

      await execAsync(
        `docker exec ${safeId} bash -c "echo '${base64Content}' | base64 -d > ${configPath}"`,
        { timeout: 10000 },
      );

      console.log(
        `Telegram reconfigured for instance ${safeId}: ${updates.join(", ")}`,
      );

      let message = `Telegram configuration updated successfully. Fields updated: ${updates.join(", ")}. Please restart the instance to apply changes.`;

      // Restart container if botToken was updated
      if (botToken && updates.includes("botToken")) {
        try {
          await execAsync(`docker restart ${safeId}`, { timeout: 30000 });
          console.log(`Container ${safeId} restarted after bot token update`);
          message = `Telegram configuration updated successfully. Container restarted to apply changes.`;
        } catch (restartErr) {
          console.error("Failed to restart container:", restartErr.message);
          message = `Telegram configuration updated. Restart may be needed to apply changes.`;
        }
      }

      res.json({
        success: true,
        instanceId: safeId,
        updates,
        message,
        restartRequired: false,
      });
    } catch (error) {
      console.error("Telegram reconfigure error:", error.message);
      res.status(500).json({ error: error.message });
    }
  },
);

// Get Telegram configuration
app.get("/instances/:id/telegram/config", authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    const safeId = sanitizeInput(id);

    // Check if container exists and is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    // Read current config
    const configPath = "/home/claw/.openclaw/openclaw.json";
    const { stdout: configContent } = await execAsync(
      `docker exec ${safeId} cat ${configPath} 2>&1 || echo "__FILE_NOT_FOUND__"`,
      { timeout: 10000 },
    );

    if (configContent.trim() === "__FILE_NOT_FOUND__") {
      return res.status(404).json({ error: "Config file not found" });
    }

    let config;
    try {
      config = JSON.parse(configContent);
    } catch (e) {
      return res.status(500).json({ error: "Invalid config file format" });
    }

    const telegramConfig = config.channels?.telegram || {};

    res.json({
      instanceId: safeId,
      enabled: telegramConfig.enabled ?? false,
      botToken: telegramConfig.botToken ? "***REDACTED***" : null,
      hasBotToken: !!telegramConfig.botToken,
      dmPolicy: telegramConfig.dmPolicy || "pairing",
      groupPolicy: telegramConfig.groupPolicy || "allowlist",
      allowFrom: telegramConfig.allowFrom || [],
      streamMode: telegramConfig.streamMode || "partial",
    });
  } catch (error) {
    console.error("Get Telegram config error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Change AI model for an instance
app.post("/instances/:id/model", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { model } = req.body;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    if (!model || typeof model !== "string") {
      return res.status(400).json({ error: "Model identifier is required" });
    }

    const safeId = sanitizeInput(id);
    const safeModel = sanitizeInput(model);

    // Check if container exists and is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    // Read current config
    const configPath = "/home/claw/.openclaw/openclaw.json";
    const { stdout: configContent } = await execAsync(
      `docker exec ${safeId} cat ${configPath} 2>&1 || echo "__FILE_NOT_FOUND__"`,
      { timeout: 10000 },
    );

    if (configContent.trim() === "__FILE_NOT_FOUND__") {
      return res.status(404).json({ error: "Config file not found" });
    }

    let config;
    try {
      config = JSON.parse(configContent);
    } catch (e) {
      return res.status(500).json({ error: "Invalid config file format" });
    }

    // Update model in config
    if (!config.agents) config.agents = {};
    if (!config.agents.defaults) config.agents.defaults = {};
    if (!config.agents.defaults.model) config.agents.defaults.model = {};

    const previousModel = config.agents.defaults.model.primary;
    config.agents.defaults.model.primary = safeModel;

    // Write updated config
    const updatedConfigStr = JSON.stringify(config, null, 2);
    const base64Content = Buffer.from(updatedConfigStr).toString("base64");

    await execAsync(
      `docker exec ${safeId} bash -c "echo '${base64Content}' | base64 -d > ${configPath}"`,
      { timeout: 10000 },
    );

    console.log(
      `Model changed for instance ${safeId}: ${previousModel} -> ${safeModel}`,
    );

    res.json({
      success: true,
      instanceId: safeId,
      previousModel,
      newModel: safeModel,
      message:
        "Model updated successfully. Please restart the instance to apply changes.",
      restartRequired: true,
    });
  } catch (error) {
    console.error("Model change error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// ===== CONFIG FILE MANAGEMENT ENDPOINTS =====

// Read config file from container
app.get("/config/:id/read", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { path: filePath = ".openclaw/openclaw.json" } = req.query;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    const safeId = sanitizeInput(id);
    const safePath = String(filePath).replace(/[^a-zA-Z0-9_./-]/g, "");

    // Only allow files within ~/.openclaw directory for security
    if (safePath.includes("..") || safePath.startsWith("/")) {
      return res.status(400).json({ error: "Invalid file path" });
    }

    const fullPath = `/home/claw/${safePath}`;

    // Check if container exists and is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    // Read file content
    const { stdout } = await execAsync(
      `docker exec ${safeId} cat ${fullPath} 2>&1 || echo "__FILE_NOT_FOUND__"`,
      { timeout: 10000 },
    );

    if (stdout.trim() === "__FILE_NOT_FOUND__") {
      return res.status(404).json({
        error: "File not found",
        path: safePath,
      });
    }

    // Try to parse as JSON if it's a JSON file
    let content = stdout;
    let isJson = false;
    if (safePath.endsWith(".json")) {
      try {
        content = JSON.parse(stdout);
        isJson = true;
      } catch (e) {
        // Not valid JSON, return as string
      }
    }

    res.json({
      instanceId: safeId,
      path: safePath,
      content,
      isJson,
      size: stdout.length,
    });
  } catch (error) {
    console.error("Config read error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Write/update config file in container
app.post("/config/:id/write", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { path: filePath, content } = req.body;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    if (!filePath || typeof filePath !== "string") {
      return res.status(400).json({ error: "File path is required" });
    }

    if (content === undefined) {
      return res.status(400).json({ error: "File content is required" });
    }

    const safeId = sanitizeInput(id);
    const safePath = String(filePath).replace(/[^a-zA-Z0-9_./-]/g, "");

    // Only allow files within ~/.openclaw directory for security
    if (safePath.includes("..") || safePath.startsWith("/")) {
      return res.status(400).json({ error: "Invalid file path" });
    }

    // Check if container exists and is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    const fullPath = `/home/claw/${safePath}`;

    // Ensure directory exists
    const dirPath = path.dirname(fullPath);
    await execAsync(`docker exec ${safeId} mkdir -p ${dirPath}`, {
      timeout: 5000,
    });

    // Convert content to string if it's an object (JSON)
    const contentStr =
      typeof content === "object"
        ? JSON.stringify(content, null, 2)
        : String(content);

    // Limit file size (1MB max)
    if (contentStr.length > 1024 * 1024) {
      return res.status(400).json({ error: "File size exceeds 1MB limit" });
    }

    // Write file content using base64 to handle special characters
    const base64Content = Buffer.from(contentStr).toString("base64");
    await execAsync(
      `docker exec ${safeId} bash -c "echo '${base64Content}' | base64 -d > ${fullPath}"`,
      { timeout: 10000 },
    );

    // Get file size after write
    const { stdout: sizeOutput } = await execAsync(
      `docker exec ${safeId} stat -c%s ${fullPath} 2>/dev/null || echo "0"`,
      { timeout: 5000 },
    );

    res.json({
      success: true,
      instanceId: safeId,
      path: safePath,
      size: parseInt(sizeOutput.trim()) || contentStr.length,
      message: "Config file saved successfully",
    });
  } catch (error) {
    console.error("Config write error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// List directory contents in ~/.openclaw
app.get("/config/:id/list", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { path: subPath = ".openclaw" } = req.query;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    const safeId = sanitizeInput(id);
    const safeSubPath = String(subPath).replace(/[^a-zA-Z0-9_./-]/g, "");

    // Only allow paths within home directory for security
    if (safeSubPath.includes("..") || safeSubPath.startsWith("/")) {
      return res.status(400).json({ error: "Invalid path" });
    }

    const fullPath = `/home/claw/${safeSubPath}`;

    // Check if container exists and is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    // List directory contents
    const { stdout: files } = await execAsync(
      `docker exec ${safeId} find ${fullPath} -maxdepth 1 -type f 2>/dev/null | head -50 || echo ""`,
      { timeout: 10000 },
    );

    const { stdout: dirs } = await execAsync(
      `docker exec ${safeId} find ${fullPath} -maxdepth 1 -type d 2>/dev/null | tail -n +2 | head -20 || echo ""`,
      { timeout: 10000 },
    );

    const fileList = files
      .trim()
      .split("\n")
      .filter((f) => f)
      .map((f) => ({
        name: path.basename(f),
        path: f.replace("/home/claw/", ""),
        type: "file",
      }));

    const dirList = dirs
      .trim()
      .split("\n")
      .filter((d) => d)
      .map((d) => ({
        name: path.basename(d),
        path: d.replace("/home/claw/", ""),
        type: "directory",
      }));

    res.json({
      instanceId: safeId,
      path: safeSubPath,
      files: fileList,
      directories: dirList,
      totalFiles: fileList.length,
      totalDirectories: dirList.length,
    });
  } catch (error) {
    console.error("Config list error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// ===== WORKSPACE FILE MANAGEMENT ENDPOINTS =====

// List files in workspace directory
app.get("/workspace/:id/files", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { path: subPath = "." } = req.query;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    const safeId = sanitizeInput(id);

    // Check if container exists and is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    // Sanitize path to prevent directory traversal
    const safeSubPath = String(subPath).replace(/[^a-zA-Z0-9_./-]/g, "");
    const workspacePath = `/home/claw/.openclaw/workspace/${safeSubPath}`;

    // List files using find command
    const { stdout } = await execAsync(
      `docker exec ${safeId} find ${workspacePath} -maxdepth 1 -type f -name "*.md" 2>/dev/null | head -100 || echo ""`,
      { timeout: 10000 },
    );

    const files = stdout
      .trim()
      .split("\n")
      .filter((f) => f && f.endsWith(".md"))
      .map((fullPath) => ({
        name: path.basename(fullPath),
        path: fullPath.replace("/home/claw/.openclaw/workspace/", ""),
        fullPath,
      }));

    res.json({
      instanceId: safeId,
      path: safeSubPath,
      files,
      count: files.length,
    });
  } catch (error) {
    console.error("Workspace files list error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Read a file from workspace
app.get("/workspace/:id/file", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { path: filePath } = req.query;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    if (!filePath || typeof filePath !== "string") {
      return res.status(400).json({ error: "File path is required" });
    }

    const safeId = sanitizeInput(id);

    // Check if container exists and is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    // Sanitize file path to prevent directory traversal
    const safeFilePath = String(filePath).replace(/[^a-zA-Z0-9_./-]/g, "");
    if (!safeFilePath.endsWith(".md")) {
      return res.status(400).json({ error: "Only .md files are allowed" });
    }

    const fullPath = `/home/claw/.openclaw/workspace/${safeFilePath}`;

    // Read file content
    const { stdout } = await execAsync(
      `docker exec ${safeId} cat ${fullPath} 2>&1 || echo "__FILE_NOT_FOUND__"`,
      { timeout: 10000 },
    );

    if (stdout.trim() === "__FILE_NOT_FOUND__") {
      return res.status(404).json({
        error: "File not found",
        path: safeFilePath,
      });
    }

    res.json({
      instanceId: safeId,
      path: safeFilePath,
      content: stdout,
      size: stdout.length,
    });
  } catch (error) {
    console.error("Workspace file read error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Write/update a file in workspace
app.post("/workspace/:id/file", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { path: filePath, content } = req.body;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    if (!filePath || typeof filePath !== "string") {
      return res.status(400).json({ error: "File path is required" });
    }

    if (content === undefined || typeof content !== "string") {
      return res.status(400).json({ error: "File content is required" });
    }

    // Limit file size (1MB max)
    if (content.length > 1024 * 1024) {
      return res.status(400).json({ error: "File size exceeds 1MB limit" });
    }

    const safeId = sanitizeInput(id);

    // Check if container exists and is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    // Sanitize file path to prevent directory traversal
    const safeFilePath = String(filePath).replace(/[^a-zA-Z0-9_./-]/g, "");
    if (!safeFilePath.endsWith(".md")) {
      return res.status(400).json({ error: "Only .md files are allowed" });
    }

    const fullPath = `/home/claw/.openclaw/workspace/${safeFilePath}`;

    // Ensure directory exists
    const dirPath = path.dirname(fullPath);
    await execAsync(`docker exec ${safeId} mkdir -p ${dirPath}`, {
      timeout: 5000,
    });

    // Write file content using base64 to handle special characters
    const base64Content = Buffer.from(content).toString("base64");
    await execAsync(
      `docker exec ${safeId} bash -c "echo '${base64Content}' | base64 -d > ${fullPath}"`,
      { timeout: 10000 },
    );

    // Get file size after write
    const { stdout: sizeOutput } = await execAsync(
      `docker exec ${safeId} stat -c%s ${fullPath} 2>/dev/null || echo "0"`,
      { timeout: 5000 },
    );

    res.json({
      success: true,
      instanceId: safeId,
      path: safeFilePath,
      size: parseInt(sizeOutput.trim()) || content.length,
      message: "File saved successfully",
    });
  } catch (error) {
    console.error("Workspace file write error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Delete a file from workspace
app.delete("/workspace/:id/file", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { path: filePath } = req.query;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    if (!filePath || typeof filePath !== "string") {
      return res.status(400).json({ error: "File path is required" });
    }

    const safeId = sanitizeInput(id);

    // Check if container exists and is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    // Sanitize file path to prevent directory traversal
    const safeFilePath = String(filePath).replace(/[^a-zA-Z0-9_./-]/g, "");
    if (!safeFilePath.endsWith(".md")) {
      return res.status(400).json({ error: "Only .md files are allowed" });
    }

    const fullPath = `/home/claw/.openclaw/workspace/${safeFilePath}`;

    // Delete the file
    await execAsync(`docker exec ${safeId} rm -f ${fullPath}`, {
      timeout: 5000,
    });

    res.json({
      success: true,
      instanceId: safeId,
      path: safeFilePath,
      message: "File deleted successfully",
    });
  } catch (error) {
    console.error("Workspace file delete error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Download directory as zip
app.get("/workspace/:id/zip", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { path: dirPath } = req.query;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    const safeId = sanitizeInput(id);
    const safePath = String(dirPath || "workspace").replace(
      /[^a-zA-Z0-9_./-]/g,
      "",
    );
    const fullPath = `/home/claw/.openclaw/${safePath}`;

    // Check if container is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch {
      return res.status(404).json({ error: "Instance not found" });
    }

    // Check if directory exists
    const { stdout: checkDir } = await execAsync(
      `docker exec ${safeId} test -d ${fullPath} && echo "EXISTS" || echo "NOT_EXISTS"`,
    );
    if (checkDir.trim() !== "EXISTS") {
      return res.status(404).json({ error: "Directory not found" });
    }

    // Create zip file
    const zipName = `${safePath.split("/").pop() || "directory"}.zip`;
    const zipPath = `/tmp/${zipName}`;

    await execAsync(
      `docker exec ${safeId} bash -c "cd ${fullPath}/.. && zip -r ${zipPath} ${safePath.split("/").pop()} -q"`,
      { timeout: 30000 },
    );

    // Read zip file and send to client
    const { stdout: zipContent } = await execAsync(
      `docker exec ${safeId} cat ${zipPath}`,
    );

    // Clean up
    await execAsync(`docker exec ${safeId} rm -f ${zipPath}`);

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${zipName}"`);
    res.send(Buffer.from(zipContent, "base64"));
  } catch (error) {
    console.error("Workspace zip download error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Spawn Agent API running on port ${PORT}`);
  console.log(`Protect with firewall: allow only Control Plane IP`);
});

// ===== SKILLS MANAGEMENT ENDPOINTS =====

// List all available skills and their enabled/disabled status
app.get("/instances/:id/skills", authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    const safeId = sanitizeInput(id);

    // Check container is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    // Try multiple possible locations for skills:
    // 1. Bundled with openclaw npm package
    // 2. User skills directory
    // 3. Workspace skills
    const { stdout: bundledSkills } = await execAsync(
      `docker exec ${safeId} bash -c "find /usr -path '*/openclaw/skills/*/SKILL.md' 2>/dev/null | xargs -I{} dirname {} | xargs -I{} basename {} | sort -u" || echo ""`,
      { timeout: 15000 },
    );

    const { stdout: npmSkills } = await execAsync(
      `docker exec ${safeId} bash -c "find /usr/local/lib/node_modules -path '*/openclaw/skills/*/SKILL.md' 2>/dev/null | xargs -I{} dirname {} | xargs -I{} basename {} | sort -u" || echo ""`,
      { timeout: 15000 },
    );

    const { stdout: userSkills } = await execAsync(
      `docker exec ${safeId} bash -c "ls -d /home/claw/.openclaw/skills/*/SKILL.md 2>/dev/null | xargs -I{} dirname {} | xargs -I{} basename {}" || echo ""`,
      { timeout: 10000 },
    );

    const { stdout: workspaceSkills } = await execAsync(
      `docker exec ${safeId} bash -c "ls -d /home/claw/.openclaw/workspace/skills/*/SKILL.md 2>/dev/null | xargs -I{} dirname {} | xargs -I{} basename {}" || echo ""`,
      { timeout: 10000 },
    );

    // Combine all skill sources
    const allSkillOutput = `${bundledSkills}\n${npmSkills}\n${userSkills}\n${workspaceSkills}`;
    const skillNames = [
      ...new Set(allSkillOutput.trim().split("\n").filter(Boolean)),
    ].sort();

    // If no skills found via files, try using openclaw CLI
    if (skillNames.length === 0) {
      try {
        const { stdout: cliSkills } = await execAsync(
          `docker exec ${safeId} openclaw skills list --json 2>/dev/null || openclaw skills list 2>/dev/null || echo ""`,
          { timeout: 15000 },
        );
        // Parse CLI output if JSON
        if (cliSkills.includes("[") || cliSkills.includes("{")) {
          try {
            const parsed = JSON.parse(cliSkills);
            if (Array.isArray(parsed)) {
              parsed.forEach((s) => {
                if (s.name) skillNames.push(s.name);
              });
            }
          } catch (e) {
            // Try parsing text output
            cliSkills.split("\n").forEach((line) => {
              const match = line.match(/^[\s*-]*([a-zA-Z0-9_-]+)/);
              if (match && match[1]) skillNames.push(match[1]);
            });
          }
        }
      } catch (e) {
        // CLI not available or failed
      }
    }

    // Read config to get enabled/disabled status
    const configPath = "/home/claw/.openclaw/openclaw.json";
    const { stdout: configContent } = await execAsync(
      `docker exec ${safeId} cat ${configPath} 2>&1 || echo "{}"`,
      { timeout: 10000 },
    );

    let config = {};
    try {
      config = JSON.parse(configContent);
    } catch (e) {
      // ignore parse errors
    }

    const skillEntries = config?.skills?.entries || {};

    // Parse each skill's SKILL.md frontmatter for metadata
    const skills = [];
    for (const name of skillNames) {
      // Try reading frontmatter from skill - check multiple locations
      let description = "";
      let emoji = "";
      try {
        const { stdout: skillContent } = await execAsync(
          `docker exec ${safeId} bash -c "
            head -30 /usr/local/lib/node_modules/openclaw/skills/${name}/SKILL.md 2>/dev/null || \
            head -30 /home/claw/.openclaw/skills/${name}/SKILL.md 2>/dev/null || \
            head -30 /home/claw/.openclaw/workspace/skills/${name}/SKILL.md 2>/dev/null || \
            find /usr -path '*/openclaw/skills/${name}/SKILL.md' -exec head -30 {} \\; 2>/dev/null || \
            echo ''
          "`,
          { timeout: 5000 },
        );

        // Parse description from frontmatter
        const descMatch = skillContent.match(
          /description:\s*["']?(.+?)["']?\s*$/m,
        );
        if (descMatch) description = descMatch[1].trim();

        // Parse emoji from metadata
        const emojiMatch = skillContent.match(/"emoji":\s*"(.+?)"/);
        if (emojiMatch) emoji = emojiMatch[1];
      } catch (e) {
        // skip
      }

      const entry = skillEntries[name] || {};
      // enabled is true by default unless explicitly set to false
      const enabled = entry.enabled !== false;

      skills.push({
        name,
        description,
        emoji,
        enabled,
        hasApiKey: !!entry.apiKey,
        hasConfig: !!entry.config || !!entry.env,
      });
    }

    res.json({
      instanceId: safeId,
      skills,
      totalSkills: skills.length,
      enabledCount: skills.filter((s) => s.enabled).length,
    });
  } catch (error) {
    console.error("Skills list error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Toggle a skill enabled/disabled
app.post("/instances/:id/skills/toggle", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { skillName, enabled } = req.body;

    if (!isValidInstanceId(id)) {
      return res.status(400).json({ error: "Invalid instanceId format" });
    }

    if (!skillName || typeof enabled !== "boolean") {
      return res
        .status(400)
        .json({ error: "skillName and enabled (boolean) are required" });
    }

    const safeId = sanitizeInput(id);

    // Check container is running
    try {
      const { stdout: statusCheck } = await execAsync(
        `docker inspect --format='{{.State.Status}}' ${safeId}`,
      );
      if (statusCheck.trim() !== "running") {
        return res.status(400).json({ error: "Instance is not running" });
      }
    } catch (err) {
      return res.status(404).json({ error: "Instance not found" });
    }

    // Read current config
    const configPath = "/home/claw/.openclaw/openclaw.json";
    const { stdout: configContent } = await execAsync(
      `docker exec ${safeId} cat ${configPath} 2>&1 || echo "{}"`,
      { timeout: 10000 },
    );

    let config = {};
    try {
      config = JSON.parse(configContent);
    } catch (e) {
      return res.status(500).json({ error: "Invalid config file format" });
    }

    // Ensure skills.entries exists
    if (!config.skills) config.skills = {};
    if (!config.skills.entries) config.skills.entries = {};

    // Update skill entry
    if (!config.skills.entries[skillName]) {
      config.skills.entries[skillName] = {};
    }
    config.skills.entries[skillName].enabled = enabled;

    // Write updated config
    const updatedConfigStr = JSON.stringify(config, null, 2);
    const base64Content = Buffer.from(updatedConfigStr).toString("base64");

    await execAsync(
      `docker exec ${safeId} bash -c "echo '${base64Content}' | base64 -d > ${configPath}"`,
      { timeout: 10000 },
    );

    console.log(
      `Skill ${skillName} ${enabled ? "enabled" : "disabled"} for instance ${safeId}`,
    );

    res.json({
      success: true,
      instanceId: safeId,
      skillName,
      enabled,
      message: `Skill "${skillName}" has been ${enabled ? "enabled" : "disabled"}. Restart the instance to apply changes.`,
      restartRequired: true,
    });
  } catch (error) {
    console.error("Skill toggle error:", error.message);
    res.status(500).json({ error: error.message });
  }
});
