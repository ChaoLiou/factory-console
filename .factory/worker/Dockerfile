# 工人的執行層。**這一份是這座工廠自己的，腳手架不碰它。**
#
# 它只裝工人需要的東西：Node（版本照 docs/tech-spec.md）、git、gh、python3、claude。
# 沒有廠主的家目錄、沒有 ~/.config/gh、沒有 ~/.ssh。憑證只用環境變數送進來。
FROM node:26-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends git python3 ca-certificates curl gnupg \
 && curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
      -o /usr/share/keyrings/githubcli-archive-keyring.gpg \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list \
 && apt-get update && apt-get install -y --no-install-recommends gh \
 && rm -rf /var/lib/apt/lists/*

ARG CLAUDE_VERSION
RUN npm install -g "@anthropic-ai/claude-code@${CLAUDE_VERSION}" && npm cache clean --force

COPY entrypoint.sh /usr/local/bin/fac-entrypoint
COPY stream-view.py /usr/local/bin/fac-stream-view
USER node
ENTRYPOINT ["/usr/local/bin/fac-entrypoint"]
