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

COPY setup.sh /opt/openclaw/setup.sh
COPY entrypoint.sh /opt/openclaw/entrypoint.sh

RUN chmod +x /opt/openclaw/setup.sh /opt/openclaw/entrypoint.sh

USER claw

ENV PATH="/home/claw/.npm-global/bin:$PATH"

CMD ["/opt/openclaw/entrypoint.sh"]
