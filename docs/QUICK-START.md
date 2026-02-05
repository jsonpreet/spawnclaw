# SpawnClaw - Quick Start Guide

## 🚀 Fixed Issues

✅ **spawn-agent/package.json** - Added `"type": "module"`  
✅ **spawn-agent/.env** - Set SPAWNCLAW_SECRET  
✅ **control-plane/.env** - Set SPAWN_AGENT_SECRET to match

## 🎯 Start Services

### Option 1: Start All Services (Recommended)

Open 3 separate terminal windows:

**Terminal 1 - Spawn Agent**
```bash
cd spawn-agent
npm install
npm start
```

**Terminal 2 - Control Plane**
```bash
cd control-plane
npm install
npm run init-db
npm start
```

**Terminal 3 - Frontend**
```bash
cd frontend
npm install
npm run dev
```

### Option 2: Start Individually

#### 1. Spawn Agent (Compute VPS)
```bash
cd spawn-agent

# Install dependencies
npm install

# Start server
npm start

# You should see:
# Spawn Agent API running on port 4000
# Protect with firewall: allow only Control Plane IP
```

#### 2. Control Plane Backend (Control VPS)
```bash
cd control-plane

# Install dependencies
npm install

# Initialize database
npm run init-db

# Start server
npm start

# You should see:
# Control Plane API running on port 3000
# Spawn Agent URL: http://localhost:4000
# Environment: development
```

#### 3. Frontend Dashboard (Control VPS)
```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev

# Open http://localhost:3000 in your browser
```

## 📝 Environment Variables

### spawn-agent/.env
```bash
SPAWNCLAW_SECRET=spawnclaw-dev-secret-key-change-in-production
PORT=4000
```

### control-plane/.env
```bash
PORT=3000
SPAWN_AGENT_URL=http://localhost:4000
SPAWN_AGENT_SECRET=spawnclaw-dev-secret-key-change-in-production
NODE_ENV=development
```

### frontend/.env.local
```bash
NEXT_PUBLIC_API_URL=http://localhost:3000
```

## 🧪 Test the System

### 1. Test Spawn Agent
```bash
curl http://localhost:4000/health
```

**Expected Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-02-05T12:00:00.000Z"
}
```

### 2. Test Control Plane
```bash
curl http://localhost:3000/health
```

**Expected Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-02-05T12:00:00.000Z",
  "database": {
    "count": 0
  }
}
```

### 3. Test Full Flow

1. **Open browser:** http://localhost:3000

2. **Connect wallet:**
   - Click "Connect Wallet"
   - Approve MetaMask connection

3. **Create instance:**
   - Go to Dashboard
   - Click "+ Create Instance"
   - Complete wizard steps
   - Deploy instance

4. **Monitor dashboard:**
   - See instance status update
   - View instance details
   - Stop instance when done

## 🐛 Troubleshooting

### Spawn Agent won't start
```bash
# Check if port 4000 is in use
lsof -i :4000

# Kill any process using port 4000
kill -9 [PID]
```

### Control Plane won't start
```bash
# Check if port 3000 is in use
lsof -i :3000

# Kill any process using port 3000
kill -9 [PID]

# Make sure Spawn Agent is running on port 4000
```

### Frontend won't start
```bash
# Check if port 3000 is in use (Next.js uses 3000)
lsof -i :3000

# Kill any process using port 3000
kill -9 [PID]

# Make sure Control Plane is running
```

### Module type error
If you see: "SyntaxError: Cannot use import statement outside a module"

```bash
# Check spawn-agent/package.json has "type": "module"
cat spawn-agent/package.json | grep '"type"'

# If missing, add it manually
```

### Environment variable missing
If you see: "SPAWNCLAW_SECRET environment variable is required"

```bash
# Check .env file exists
ls -la spawn-agent/.env

# Check if SPAWNCLAW_SECRET is set
cat spawn-agent/.env | grep SPAWNCLAW_SECRET

# If missing or using placeholder, create proper .env
cp spawn-agent/.env.example spawn-agent/.env
# Edit spawn-agent/.env and set real secret
```

### Database not found
If you see database errors in Control Plane:

```bash
# Check if database was initialized
ls -la control-plane/spawnclaw.db

# If missing, initialize it
cd control-plane
npm run init-db
```

### Docker not running
If Spawn Agent returns Docker errors:

```bash
# Check if Docker is running
docker ps

# If Docker is stopped, start it
docker start

# On macOS with Colima:
colima start

# On macOS with Docker Desktop:
open -a Docker
```

## 📊 Verify All Services Running

```bash
# Check Spawn Agent (port 4000)
curl http://localhost:4000/health

# Check Control Plane (port 3000)
curl http://localhost:3000/health

# Check Frontend (port 3000)
curl http://localhost:3000
```

## 🎯 Next Steps After System is Running

1. **Open browser:** http://localhost:3000

2. **Connect wallet:** Click "Connect Wallet" button

3. **Create instance:** Complete 4-step wizard

4. **Test flow:**
   - Create instance
   - Check dashboard for status
   - View instance details
   - Stop instance

## 📚 Documentation

- [Main README](../README.md) - Project overview
- [FINAL-STATUS](../FINAL-STATUS.md) - Complete status
- [Docker Runtime](../docker-runtime/README.md) - Docker image
- [Spawn Agent API](../spawn-agent/README.md) - API docs
- [Control Plane API](../control-plane/README.md) - API docs
- [Frontend](../frontend/README.md) - Frontend docs

## 🔄 Development Workflow

### Hot Reload (All Services)

```bash
# Spawn Agent - Terminal 1
cd spawn-agent && npm run dev

# Control Plane - Terminal 2
cd control-plane && npm run dev

# Frontend - Terminal 3
cd frontend && npm run dev
```

Changes will be hot-reloaded automatically!

## 🌐 Access Points

Once all services are running:

- **Frontend:** http://localhost:3000
- **Control Plane API:** http://localhost:3000
- **Spawn Agent API:** http://localhost:4000
- **OpenClaw Gateway:** http://localhost:18789 (after instance creation)

## 🔒 Security Notes

These are development secrets. For production:

1. Change SPAWNCLAW_SECRET to a strong random string
2. Use HTTPS in production
3. Configure firewall rules
4. Don't commit .env files to git
5. Use environment variable management
6. Rotate secrets regularly

## ✅ Success Checklist

Before proceeding, verify:

- [ ] Spawn Agent running on port 4000
- [ ] Control Plane running on port 3000
- [ ] Frontend running on port 3000
- [ ] All services can reach each other
- [ ] Database initialized
- [ ] Health checks passing

All checked? You're ready to create your first AI agent instance!

## 🚀 Quick Start Commands

Copy and paste these commands:

```bash
# Terminal 1
cd spawn-agent && npm install && npm start

# Terminal 2
cd control-plane && npm install && npm run init-db && npm start

# Terminal 3
cd frontend && npm install && npm run dev
```

Then open http://localhost:3000 in your browser!

## 💡 Tips

- Use 3 separate terminal windows (tabs work great!)
- Keep terminals visible to see logs
- Refresh browser after making code changes
- Check browser console for errors
- Check terminal for errors
- Use browser DevTools for debugging
- Clear .next cache if needed: `rm -rf frontend/.next`
