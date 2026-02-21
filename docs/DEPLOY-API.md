# Deploying the Control Plane API

## Can you deploy the API on Vercel?

**Not as-is.** The Control Plane API is a **long-running Express server** with state and background work. Vercel is built for **serverless** (short, stateless requests). Here’s why it doesn’t fit:

| Requirement | Current API | Vercel |
|-------------|-------------|--------|
| Process model | One process, `app.listen()` | One handler per request, no long-lived process |
| In-memory state | Compute pool (providers), provisioning jobs, rate limiter | No shared memory between requests |
| Background jobs | `setInterval` for usage sync, rate limiter, provision stream | No persistent timers |
| Long-lived responses | Provisioning SSE stream (can run minutes) | Max 10s (Hobby) / 60s (Pro) per request |

So the API would need a major refactor (e.g. move state to DB/Redis, replace SSE with polling, run sync via cron or external worker) to run on Vercel, and provisioning would still be awkward.

## Where to deploy the API instead

Use a platform that runs a **long-lived Node process** and can keep a port open:

- **Railway** – Simple Node deploy, env vars, Postgres add-on. Good default.
- **Render** – Web Service (not Static Site), Node, free tier has cold starts.
- **Fly.io** – Run a Dockerfile or `fly launch`; global regions.
- **A small VPS** – Same box as one spawn-agent or a dedicated “control” server (see [MULTI-SERVER.md](./MULTI-SERVER.md)).
- **Google Cloud Run / AWS ECS / etc.** – If you already use them; run the API as a single long-running container.

All of these can run `node apps/api/index.js` (or `pnpm --filter api start`) with a `DATABASE_URL` and the rest of the env from `spawnclaw-api.env`.

## Summary

- **Vercel:** use it for the **admin panel** or **web app** (Next.js), not for this API.
- **API:** deploy to Railway, Render, Fly.io, or a VPS so it can keep one process running, hold in-memory state, and support long-lived provisioning streams.


cd /path/to/spawnclaw   # or /opt/spawnclaw on server
git pull
pnpm install
bash scripts/copy-env.sh
pm2 restart spawnclaw-api spawn-agent
curl http://localhost:6702/health
pm2 logs spawnclaw-api
sudo ufw status | grep 6702
ss -tlnp | grep 6702
sudo ufw allow 6702/tcp
sudo ufw reload
sudo ufw status



docker run -d --name a30c75a4-e835-4c6e-8714-e0a0e47d0556 \
  -e OPENROUTER_API_KEY="331c645c03a89c9b5fbcea02a11ee4bde6e5e8426a264600fd1a73a46e271ecd" \
  -e TG_BOT_TOKEN="8301905692:AAFqzj8jakz0wqNsuesCqTfNobspiTYdkg8" \
  -p 18789:18789 \
  spawnclaw-runtime

  docker exec a30c75a4-e835-4c6e-8714-e0a0e47d0556 openclaw doctor --fix