import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { verifyBaseDeposit, verifySolanaDeposit } from './verify-deposit.js';
import {
  getUserByWalletOrId,
  getInstancesByUserId,
  getInstanceByIdAndUser,
  getChannelsByInstanceId,
  insertInstance,
  insertInstanceChannels,
  updateInstanceStatus,
  insertPayment,
  getInstanceCount,
  updateUserBlock,
  getUserBalance,
  getDepositByTxHash,
  insertDeposit,
  incrementUserBalance,
  deductUserBalance,
  ensureUserByWallet,
  toCamel
} from './db.js';

const app = express();
const ADMIN_SECRET = process.env.ADMIN_SECRET || process.env.CONTROL_PLANE_ADMIN_SECRET;

const PORT = process.env.PORT || 3000;
const SPAWN_AGENT_URL = process.env.SPAWN_AGENT_URL || 'http://localhost:4000';
const SPAWN_AGENT_SECRET = process.env.SPAWN_AGENT_SECRET;
// Custom token deposit: treasury addresses and token config (add x402 support in next phase)
const TREASURY_BASE = (process.env.TREASURY_BASE || '').split(',').map(s => s.trim()).filter(Boolean);
const TREASURY_SOLANA = (process.env.TREASURY_SOLANA || '').split(',').map(s => s.trim()).filter(Boolean);
const TOKEN_ADDRESS_BASE = process.env.TOKEN_ADDRESS_BASE || '';
const TOKEN_ADDRESS_SOLANA = process.env.TOKEN_ADDRESS_SOLANA || '';
const TOKEN_DECIMALS_BASE = Number(process.env.TOKEN_DECIMALS_BASE) || 18;
const TOKEN_DECIMALS_SOLANA = Number(process.env.TOKEN_DECIMALS_SOLANA) || 6;
const PACKAGE_TOKEN_AMOUNT = Number(process.env.PACKAGE_TOKEN_AMOUNT) || 1e6;
const BASE_RPC_URL = process.env.BASE_RPC_URL || 'https://mainnet.base.org';
const SOLANA_RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';

if (!SPAWN_AGENT_SECRET) {
  console.error('ERROR: SPAWN_AGENT_SECRET environment variable is required');
  process.exit(1);
}

function getAuthHeader(req) {
  return req.headers.authorization?.replace('Bearer ', '');
}

async function callSpawnAgent(endpoint, data) {
  try {
    const response = await fetch(`${SPAWN_AGENT_URL}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SPAWN_AGENT_SECRET}`
      },
      body: JSON.stringify(data)
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Spawn Agent error: ${error}`);
    }

    return await response.json();
  } catch (error) {
    console.error('Spawn Agent call failed:', error.message);
    throw error;
  }
}

app.use(express.json());

app.get('/api/treasury', (_req, res) => {
  res.json({ base: TREASURY_BASE, solana: TREASURY_SOLANA });
});

app.get('/api/balance', async (req, res) => {
  const userId = getAuthHeader(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (user.blocked_at) {
      return res.status(403).json({ error: 'Account is blocked' });
    }
    const balance = await getUserBalance(user.id);
    const packages = Math.floor(balance / PACKAGE_TOKEN_AMOUNT);
    res.json({ balance, packages });
  } catch (error) {
    console.error('Get balance failed:', error.message);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/deposits/verify', async (req, res) => {
  const wallet = getAuthHeader(req);
  if (!wallet) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const { chain, txHash } = req.body || {};
  if (!chain || !txHash || typeof txHash !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid chain and txHash' });
  }
  const chainNorm = String(chain).toLowerCase();
  if (chainNorm !== 'base' && chainNorm !== 'solana') {
    return res.status(400).json({ error: 'chain must be base or solana' });
  }
  const txHashTrim = txHash.trim();
  if (!txHashTrim) {
    return res.status(400).json({ error: 'txHash is required' });
  }
  try {
    const user = await ensureUserByWallet(wallet);
    if (user.blocked_at) {
      return res.status(403).json({ error: 'Account is blocked' });
    }
    const existing = await getDepositByTxHash(txHashTrim);
    if (existing) {
      const balance = await getUserBalance(user.id);
      const packages = Math.floor(balance / PACKAGE_TOKEN_AMOUNT);
      return res.json({
        balance,
        packages,
        credited: 0,
        alreadyCredited: true,
      });
    }
    let amount;
    if (chainNorm === 'base') {
      if (!TREASURY_BASE.length || !TOKEN_ADDRESS_BASE) {
        return res.status(503).json({ error: 'Base deposit not configured' });
      }
      const result = await verifyBaseDeposit(
        txHashTrim,
        wallet,
        TREASURY_BASE,
        TOKEN_ADDRESS_BASE,
        BASE_RPC_URL
      );
      amount = result.amount;
    } else {
      if (!TREASURY_SOLANA.length || !TOKEN_ADDRESS_SOLANA) {
        return res.status(503).json({ error: 'Solana deposit not configured' });
      }
      const result = await verifySolanaDeposit(
        txHashTrim,
        wallet,
        TREASURY_SOLANA,
        TOKEN_ADDRESS_SOLANA,
        SOLANA_RPC_URL
      );
      amount = result.amount;
    }
    await insertDeposit({
      id: uuidv4(),
      user_id: user.id,
      chain: chainNorm,
      tx_hash: txHashTrim,
      from_address: wallet,
      amount: String(amount),
    });
    await incrementUserBalance(user.id, amount);
    const balance = await getUserBalance(user.id);
    const packages = Math.floor(balance / PACKAGE_TOKEN_AMOUNT);
    res.json({
      balance,
      packages,
      credited: amount,
      alreadyCredited: false,
    });
  } catch (error) {
    console.error('Deposit verify failed:', error.message);
    res.status(400).json({ error: error.message || 'Verification failed' });
  }
});

app.post('/api/instances/create', async (req, res) => {
  const userId = getAuthHeader(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { activator = 'general', channel, channelConfig, selectedModels = [] } = req.body;

  if (!activator || !channel || !channelConfig) {
    return res.status(400).json({
      error: 'Missing required fields: activator, channel, channelConfig'
    });
  }

  // Custom token deposit: gate by balance; add x402 support in next phase (USE_X402 env).
  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    const effectiveUserId = user.id;
    if (user.blocked_at) {
      return res.status(403).json({ error: 'Account is blocked' });
    }

    const balance = await getUserBalance(effectiveUserId);
    if (balance < PACKAGE_TOKEN_AMOUNT) {
      return res.status(403).json({
        error: 'Insufficient balance; deposit tokens first',
        balance,
        packages: Math.floor(balance / PACKAGE_TOKEN_AMOUNT),
      });
    }
    await deductUserBalance(effectiveUserId, PACKAGE_TOKEN_AMOUNT);

    const instanceId = uuidv4();
    const ch = channel;
    const cc = channelConfig;
    const sm = selectedModels || [];
    const spawnAgentData = {
      instanceId,
      memory: '512m',
      cpus: '1',
      gatewayPort: 18789
    };
    switch (ch) {
      case 'telegram':
        if (!cc.telegramBotToken) {
          return res.status(400).json({ error: 'telegramBotToken is required' });
        }
        spawnAgentData.tgToken = cc.telegramBotToken;
        spawnAgentData.anthropicApiKey = user.api_key;
        break;
      case 'whatsapp':
        if (!cc.phoneNumber) {
          return res.status(400).json({ error: 'phoneNumber is required' });
        }
        spawnAgentData.whatsappPhone = cc.phoneNumber;
        spawnAgentData.anthropicApiKey = user.api_key;
        break;
      default:
        return res.status(400).json({ error: `Channel ${ch} not supported` });
    }

    const spawnResult = await callSpawnAgent('/spawn', spawnAgentData);

    await insertInstance({
      id: instanceId,
      user_id: effectiveUserId,
      activator,
      channel: ch,
      channel_config: JSON.stringify(cc),
      selected_models: JSON.stringify(sm),
      gateway_endpoint: spawnResult.gatewayEndpoint || 'ws://0.0.0.0:18789',
      container_id: spawnResult.containerId,
      status: 'running',
      memory: '512m',
      cpus: '1'
    });

    await insertInstanceChannels({
      id: uuidv4(),
      instance_id: instanceId,
      channel_type: ch,
      token: cc.telegramBotToken || null,
      allowlist: cc.phoneNumber || null
    });

    await insertPayment({
      id: uuidv4(),
      user_id: effectiveUserId,
      amount: PACKAGE_TOKEN_AMOUNT,
      currency: 'TOKEN',
      status: 'completed',
      external_id: null,
      package_type: 'instance_create'
    });

    res.json({
      instanceId,
      status: 'running',
      gatewayEndpoint: spawnResult.gatewayEndpoint,
      activator,
      channel: ch,
      createdAt: new Date().toISOString()
    });
  } catch (error) {
    console.error('Instance creation failed:', error.message);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/instances', async (req, res) => {
  const userId = getAuthHeader(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.blocked_at) return res.status(403).json({ error: 'Account is blocked' });

    const instances = await getInstancesByUserId(user.id);
    res.json(instances);
  } catch (error) {
    console.error('List instances failed:', error.message);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/instances/:id', async (req, res) => {
  const userId = getAuthHeader(req);
  const { id } = req.params;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.blocked_at) return res.status(403).json({ error: 'Account is blocked' });

    const instance = await getInstanceByIdAndUser(id, user.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });

    const channelRows = await getChannelsByInstanceId(id);
    const out = toCamel(instance);
    out.selectedModels = JSON.parse(instance.selected_models || '[]');
    out.channelConfig = JSON.parse(instance.channel_config || '{}');
    out.gatewayEndpoint = instance.gateway_endpoint;
    out.channels = channelRows;
    res.json(out);
  } catch (error) {
    console.error('Get instance failed:', error.message);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/instances/:id/stop', async (req, res) => {
  const userId = getAuthHeader(req);
  const { id } = req.params;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.blocked_at) return res.status(403).json({ error: 'Account is blocked' });

    const instance = await getInstanceByIdAndUser(id, user.id);
    if (!instance) {
      return res.status(404).json({ error: 'Instance not found' });
    }

    if (instance.status === 'stopped') {
      return res.json({ status: 'already_stopped' });
    }

    await callSpawnAgent('/stop', { instanceId: id });
    await updateInstanceStatus(id, 'stopped');

    res.json({
      instanceId: id,
      status: 'stopped',
      stoppedAt: new Date().toISOString()
    });
  } catch (error) {
    console.error('Stop instance failed:', error.message);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/instances/:id/status', async (req, res) => {
  const userId = getAuthHeader(req);
  const { id } = req.params;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.blocked_at) return res.status(403).json({ error: 'Account is blocked' });

    const instance = await getInstanceByIdAndUser(id, user.id);
    if (!instance) {
      return res.status(404).json({ error: 'Instance not found' });
    }

    const response = await fetch(`${SPAWN_AGENT_URL}/status/${id}`, {
      headers: {
        'Authorization': `Bearer ${SPAWN_AGENT_SECRET}`
      }
    });
    const statusData = await response.json();

    await updateInstanceStatus(id, statusData.status);

    res.json({
      instanceId: id,
      status: statusData.status,
      gatewayEndpoint: instance.gateway_endpoint,
      lastChecked: new Date().toISOString()
    });
  } catch (error) {
    console.error('Status check failed:', error.message);
    res.status(500).json({ error: error.message });
  }
});

function requireAdmin(req, res, next) {
  const secret = req.headers.authorization?.replace('Bearer ', '');
  if (!ADMIN_SECRET || secret !== ADMIN_SECRET) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
}

app.patch('/api/admin/users/:id/block', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { blocked, reason } = req.body ?? {};
  try {
    if (typeof blocked !== 'boolean') {
      return res.status(400).json({ error: 'body.blocked (boolean) is required' });
    }
    await updateUserBlock(id, blocked, reason);
    res.json({ userId: id, blocked, blockedAt: blocked ? new Date().toISOString() : null });
  } catch (error) {
    console.error('Block user failed:', error.message);
    res.status(500).json({ error: error.message });
  }
});

app.get('/health', async (req, res) => {
  try {
    const count = await getInstanceCount();
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: { count }
    });
  } catch (err) {
    res.status(500).json({ status: 'error', timestamp: new Date().toISOString() });
  }
});

app.listen(PORT, () => {
  console.log(`Control Plane API running on port ${PORT}`);
  console.log(`Spawn Agent URL: ${SPAWN_AGENT_URL}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});
