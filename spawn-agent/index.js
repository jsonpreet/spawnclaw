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

    let envVars = "";

    if (tgToken) envVars += `-e TG_BOT_TOKEN="${tgToken}" `;
    if (anthropicApiKey) envVars += `-e ANTHROPIC_API_KEY="${anthropicApiKey}" `;
    if (openaiApiKey) envVars += `-e OPENAI_API_KEY="${openaiApiKey}" `;
    if (geminiApiKey) envVars += `-e GEMINI_API_KEY="${geminiApiKey}" `;
    if (zaiApiKey) envVars += `-e ZAI_API_KEY="${zaiApiKey}" `;
    if (aiGatewayApiKey) envVars += `-e AI_GATEWAY_API_KEY="${aiGatewayApiKey}" `;
    envVars += `-e GATEWAY_PORT="${gatewayPort}" `;
    envVars += `-e GATEWAY_BIND="${gatewayBind}" `;
    if (whatsappPhone) envVars += `-e WHATSAPP_PHONE="${whatsappPhone}" `;
    envVars += `-e INSTALL_DAEMON="${installDaemon}" `;

    const dockerCmd = `docker run -d --name ${instanceId} \
      --memory=${memory} --cpus=${cpus} \
      -p ${gatewayPort}:${gatewayPort} \
      ${envVars} \
      spawnclaw-runtime`;

    const { stdout, stderr } = await execAsync(dockerCmd);

    if (stderr) {
      console.error("Docker error:", stderr);
    }

    res.json({ 
      status: "running", 
      instanceId, 
      containerId: stdout.trim(),
      gatewayPort,
      gatewayEndpoint: `ws://${gatewayBind}:${gatewayPort}`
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

    await execAsync(`docker stop ${instanceId}`);
    await execAsync(`docker rm ${instanceId}`);

    res.json({ status: "stopped", instanceId });
  } catch (error) {
    console.error("Stop error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.get("/status/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const { stdout } = await execAsync(`docker inspect --format='{{.State.Status}}' ${id}`);

    const status = stdout.trim();

    res.json({ instanceId: id, status });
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
