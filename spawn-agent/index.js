import "dotenv/config";
import express from "express";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

const app = express();
app.use(express.json());

const SECRET = process.env.SPAWNCLAW_SECRET;
const PORT = process.env.PORT || 4000;

if (!SECRET) {
  console.error("ERROR: SPAWNCLAW_SECRET environment variable is required");
  process.exit(1);
}

// Sanitize input to prevent shell injection
function sanitizeInput(input) {
  if (typeof input !== 'string') return '';
  // Only allow alphanumeric, dash, underscore for IDs
  return input.replace(/[^a-zA-Z0-9_-]/g, '');
}

// Escape shell arguments for environment variables
function escapeShellArg(arg) {
  if (typeof arg !== 'string') return '';
  // Escape single quotes and wrap in single quotes
  return "'" + arg.replace(/'/g, "'\\''") + "'";
}

// Validate instance ID format
function isValidInstanceId(id) {
  if (!id || typeof id !== 'string') return false;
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
      anthropicApiKey,
      openaiApiKey,
      geminiApiKey,
      zaiApiKey,
      aiGatewayApiKey,
      gatewayPort = "18789",
      gatewayBind = "0.0.0.0",
      whatsappPhone,
      installDaemon = "false"
    } = req.body;

    if (!instanceId) {
      return res.status(400).json({ error: "instanceId is required" });
    }

    // Validate and sanitize instanceId to prevent shell injection
    if (!isValidInstanceId(instanceId)) {
      return res.status(400).json({ error: "Invalid instanceId format. Use alphanumeric characters, dashes, and underscores only." });
    }

    const safeInstanceId = sanitizeInput(instanceId);
    const safeMemory = sanitizeInput(memory) || "512m";
    const safeCpus = sanitizeInput(cpus) || "1";
    const safePort = sanitizeInput(gatewayPort) || "18789";
    const safeBind = gatewayBind === "0.0.0.0" ? "0.0.0.0" : sanitizeInput(gatewayBind);

    // Build environment variables safely
    const envVars = [];

    if (tgToken) envVars.push(`-e TG_BOT_TOKEN=${escapeShellArg(tgToken)}`);
    if (anthropicApiKey) envVars.push(`-e ANTHROPIC_API_KEY=${escapeShellArg(anthropicApiKey)}`);
    if (openaiApiKey) envVars.push(`-e OPENAI_API_KEY=${escapeShellArg(openaiApiKey)}`);
    if (geminiApiKey) envVars.push(`-e GEMINI_API_KEY=${escapeShellArg(geminiApiKey)}`);
    if (zaiApiKey) envVars.push(`-e ZAI_API_KEY=${escapeShellArg(zaiApiKey)}`);
    if (aiGatewayApiKey) envVars.push(`-e AI_GATEWAY_API_KEY=${escapeShellArg(aiGatewayApiKey)}`);
    envVars.push(`-e GATEWAY_PORT=${escapeShellArg(safePort)}`);
    envVars.push(`-e GATEWAY_BIND=${escapeShellArg(safeBind)}`);
    if (whatsappPhone) envVars.push(`-e WHATSAPP_PHONE=${escapeShellArg(whatsappPhone)}`);
    envVars.push(`-e INSTALL_DAEMON=${escapeShellArg(installDaemon)}`);

    const dockerCmd = `docker run -d --name ${safeInstanceId} \
      --memory=${safeMemory} --cpus=${safeCpus} \
      -p ${safePort}:${safePort} \
      ${envVars.join(' ')} \
      spawnclaw-runtime`;

    const { stdout, stderr } = await execAsync(dockerCmd);

    if (stderr) {
      console.error("Docker stderr:", stderr);
    }

    res.json({
      status: "running",
      instanceId: safeInstanceId,
      containerId: stdout.trim(),
      gatewayPort: safePort,
      gatewayEndpoint: `ws://${safeBind}:${safePort}`
    });
  } catch (error) {
    console.error("Spawn error:", error.message);
    res.status(500).json({ error: error.message });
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

    const { stdout } = await execAsync(`docker inspect --format='{{.State.Status}}' ${safeId}`);

    const status = stdout.trim();

    res.json({ instanceId: safeId, status });
  } catch (error) {
    if (error.message.includes("No such object")) {
      return res.status(404).json({ error: "Instance not found", instanceId: req.params.id });
    }
    console.error("Status error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`Spawn Agent API running on port ${PORT}`);
  console.log(`Protect with firewall: allow only Control Plane IP`);
});
