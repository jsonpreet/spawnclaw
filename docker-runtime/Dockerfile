FROM node:22-slim

WORKDIR /opt/openclaw

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    bash \
    curl \
    build-essential \
    python3 \
    openssh-client \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd -g 1001 claw && useradd -u 1001 -g claw -m -s /bin/bash claw

# Copy setup.sh first (changes rarely)
COPY setup.sh /opt/openclaw/setup.sh
RUN chmod +x /opt/openclaw/setup.sh

USER claw

# NODE_OPTIONS is set dynamically in entrypoint.sh based on container memory limit
# During build there are no cgroup limits, so set a generous default for npm install
ENV NODE_OPTIONS="--max-old-space-size=4096"
ENV PATH="/home/claw/.npm-global/bin:/home/claw/.openclaw/bin:$PATH"

# Pre-install OpenClaw during build (saves ~4 min on each container start)
# This layer is cached unless setup.sh changes
RUN /opt/openclaw/setup.sh

# Copy entrypoint.sh last (changes more often)
# This way, entrypoint changes don't invalidate the OpenClaw install cache
USER root
COPY entrypoint.sh /opt/openclaw/entrypoint.sh
RUN chmod +x /opt/openclaw/entrypoint.sh
USER claw

EXPOSE 18789

CMD ["/opt/openclaw/entrypoint.sh"]
