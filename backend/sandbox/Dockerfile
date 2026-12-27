# The machine an agent works in: Node, git, search and the agent itself. No keys, no Nudge code.
# app/sandbox/ builds this on first use, and again whenever a file in this folder changes.
FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e

RUN apt-get update \
 && apt-get install -y --no-install-recommends git ripgrep ca-certificates procps python3 \
 && rm -rf /var/lib/apt/lists/*

# Pinned: a new version can change its output, which app/loops/opencode.py reads.
RUN npm install -g @opencode/cli@2.4.6 pnpm@10.18.0 && npm cache clean --force

# /work is the code, and belongs to the agent. /nudge is ours: root keeps the original
# commit there, so the agent can compare against it but can't change it.
RUN mkdir -p /work /nudge /home/node/.npm \
 && chown node:node /work /home/node/.npm \
 && git config --system safe.directory '*'

COPY model_proxy.py /nudge/model_proxy.py
WORKDIR /work
CMD ["sleep", "infinity"]
