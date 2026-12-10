FROM mcr.microsoft.com/playwright:v1.64.1-noble

WORKDIR /app

# Install Google Chrome (real browser) + Xvfb for headed mode
USER root
RUN apt-get update && apt-get install -y --no-install-recommends \
    wget gnupg ca-certificates \
    && wget -q -O - https://dl.google.com/linux/linux_signing_key.pub \
       | gpg --dearmor -o /usr/share/keyrings/googlechrome-linux-keyring.gpg \
    && echo "deb [arch=amd64 signed-by=/usr/share/keyrings/googlechrome-linux-keyring.gpg] http://dl.google.com/linux/chrome/deb/ stable main" \
       > /etc/apt/sources.list.d/google-chrome.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends google-chrome-stable \
    && apt-get install -y --no-install-recommends xvfb xauth \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
RUN npm ci --ignore-scripts || npm install --ignore-scripts

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

ENV HOST=0.0.0.0 \
    PORT=3100 \
    BROWSER_HEADLESS=false \
    BROWSER_CHANNEL=chrome

EXPOSE 3100

USER pwuser

CMD ["xvfb-run", "-a", "--server-args=-screen 0 1366x768x24", "npm", "start"]
