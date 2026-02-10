# Multiple Servers (Multi-VPS) Setup

With multiple servers, the admin panel still uses **one URL**: the **Control Plane API**. That single API then talks to all your servers (spawn-agents). You do not point the admin at each server.

## Architecture

```
┌─────────────────┐     NEXT_PUBLIC_API_URL      ┌──────────────────────────┐
│  Admin Panel    │ ───────────────────────────► │  Control Plane API       │
│  (browser)      │     (one URL, e.g. :6702)    │  (one process)            │
└─────────────────┘                              └────────────┬─────────────┘
                                                               │
                                    ┌──────────────────────────┼──────────────────────────┐
                                    │                          │                          │
                                    ▼                          ▼                          ▼
                           ┌────────────────┐         ┌────────────────┐         ┌────────────────┐
                           │  Server 1      │         │  Server 2      │         │  Server N      │
                           │  spawn-agent   │         │  spawn-agent   │         │  spawn-agent   │
                           │  :4000         │         │  :4000         │         │  :4000         │
                           └────────────────┘         └────────────────┘         └────────────────┘
```

- **Admin panel**: one `NEXT_PUBLIC_API_URL` (e.g. `http://your-api-host:6702`). Never “multiple server URLs”.
- **Control Plane API**: runs once (on one machine). It has a list of **providers** (servers). Each provider has a URL (e.g. `http://vps1-ip:4000`, `http://vps2-ip:4000`).
- **Servers (VPS)**: each runs **spawn-agent** (and optionally Docker). They are **added to the API** via the admin or env; the API calls them when creating instances, updating, etc.

So with multiple servers, you still have **one admin → one API**; the API is what talks to multiple servers.

## How servers are registered

### Option 1: Admin panel (recommended)

1. Open **Admin → Servers**.
2. Click **Add Server** for each VPS: IP, name, secret (must match that VPS’s spawn-agent `SPAWNCLAW_SECRET`).
3. Optionally use **Provision** to install spawn-agent on the server via SSH.
4. Servers are stored in the **database**. The API loads them on startup and uses them for scheduling (create instance, update, restart, etc.).

### Option 2: Env var (no DB)

In the **API** `.env` (or `spawnclaw-api.env` at repo root), set:

```bash
DOCKER_PROVIDERS='[
  {"id":"vps-1","name":"US East","url":"http://1.2.3.4:4000","secret":"secret1","region":"default","maxInstances":8,"priority":10},
  {"id":"vps-2","name":"EU","url":"http://5.6.7.8:4000","secret":"secret2","region":"default","maxInstances":8,"priority":5}
]'
```

- The API uses this only when **no providers are in the database** (e.g. first run before any “Add Server”).
- Each object: `id`, `name`, `url` (spawn-agent URL), `secret` (that server’s `SPAWNCLAW_SECRET`), `region`, `maxInstances`, `priority`.

## Where to run the Control Plane API

You can run the API on:

- **A dedicated machine** (e.g. a small VPS or your own server). All other VPS run only spawn-agent. Admin `NEXT_PUBLIC_API_URL` = that machine’s URL (e.g. `http://api.example.com:6702`).
- **One of the same VPS** (e.g. VPS1 runs API + spawn-agent, VPS2 and VPS3 run only spawn-agent). Then `NEXT_PUBLIC_API_URL` = `http://vps1-public-ip:6702`.

The admin panel and the web app only need that **one** API URL. They never talk to the other servers directly.

## Summary

| You have | What you do |
|----------|-------------|
| 1 server  | Run API + spawn-agent on it. Admin `NEXT_PUBLIC_API_URL` = that server’s URL. |
| Many servers | Run **one** API somewhere (dedicated or on one VPS). Add every other VPS as a **Server** in the admin (or via `DOCKER_PROVIDERS`). Admin still uses that **one** API URL. |

Admin verification (“Verifying admin access”) always talks to that **single** API URL. With multiple servers, nothing changes for the admin panel URL; the API is the one that manages all servers.
