# Testing on localhost

Use this to confirm the API and spawn-agent work without firewall issues.

## 1. Test on the server (localhost = no firewall)

After starting the API and spawn-agent on the VPS (e.g. with PM2), **on the server** run:

```bash
curl http://localhost:4000/health   # spawn-agent
curl http://localhost:6702/health   # API
```

- If both return JSON (e.g. `{"status":"ok",...}`), the stack is running correctly. UFW does not block localhost.
- If the API works here but **not from your browser or another machine**, the problem is usually:
  - **Server firewall (UFW)** – On the VPS run: `sudo ufw status`. If 6702 is not listed or UFW is inactive, run: `sudo ufw allow 6702/tcp` then `sudo ufw reload` and `sudo ufw status`.
  - **Provider firewall** – Open TCP port **6702** in your VPS provider’s control panel (e.g. Contabo: Customer Panel → your VPS → Firewall or Security → add rule allow TCP 6702; AWS Security Group, GCP firewall, etc.).
  - **Wrong URL** – use `http://YOUR_SERVER_PUBLIC_IP:6702` (e.g. `http://173.249.24.210:6702`), not `localhost`, when calling from your laptop or browser.

## 2. Test entirely on your laptop (no server, no firewall)

To test the control plane and spawn-agent without touching the server or firewall:

1. **Clone the repo and install:**

   ```bash
   cd /path/to/spawnclaw
   pnpm install
   ```

2. **Use a local API `.env`** (e.g. `apps/api/.env.local` or `apps/api/.env`):

   - `DATABASE_URL` – local Postgres or a temporary DB (e.g. `postgres://user:pass@localhost:5432/spawnclaw`).
   - `SPAWN_AGENT_URL=http://localhost:4000`
   - `SPAWN_AGENT_SECRET` – any string (e.g. `dev-secret`); use the same in spawn-agent.
   - Other keys (OpenRouter, admin, etc.) as needed for your tests.

3. **Spawn-agent `.env`** (e.g. `spawn-agent/.env`):

   - `SPAWNCLAW_SECRET` – same as `SPAWN_AGENT_SECRET` above.
   - `PORT=4000`
   - `PUBLIC_HOST=localhost` (for local testing).

4. **Terminal 1 – spawn-agent:**

   ```bash
   cd spawn-agent && npm install && node index.js
   ```

5. **Terminal 2 – API:**

   ```bash
   cd apps/api && node index.js
   ```

6. **Test on localhost:**

   ```bash
   curl http://localhost:4000/health
   curl http://localhost:6702/health
   ```

If both respond, the API and spawn-agent work; any remaining “not working” issue is on the server (firewall, security group, or URL).
