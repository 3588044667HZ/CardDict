'use strict';

const path = require('path');
const { spawn } = require('child_process');

const { createServer } = require('../src/server/index.js');
const pkg = require('../package.json');

const ROOT = path.resolve(__dirname, '..');
const VITE_PORT = 5173;
const requestedPort = process.env.CARDDICT_PORT;
const PORT = requestedPort === undefined || requestedPort === '' ? 8765 : Number(requestedPort);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error(`[CardDict] 无效的 CARDDICT_PORT：${requestedPort}`);
  process.exit(1);
}
process.env.CARDDICT_PORT = String(PORT);

let lanServer = null;
let viteServer = null;
let electronChild = null;
let shuttingDown = false;

async function probeExistingServer(port) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/health`, {
      signal: controller.signal,
      cache: 'no-store'
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data || data.ok !== true || data.name !== 'CardDict') return null;
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function startApiServer() {
  const server = createServer({
    name: 'CardDict',
    version: pkg.version,
    port: PORT,
    rendererDir: path.join(ROOT, 'src', 'renderer', 'dist'),
    dictDir: path.join(ROOT, 'resources', 'dicts'),
    oxfordDir: path.join(ROOT, 'resources', 'oxford'),
    licensePath: path.join(ROOT, 'LICENSE')
  });
  try {
    const info = await server.start();
    lanServer = server;
    console.log(`[CardDict] API 服务已启动：http://127.0.0.1:${info.port}`);
    for (const url of info.urls) console.log(`[CardDict] 局域网地址：${url}`);
    return info;
  } catch (error) {
    if (error && error.code === 'EADDRINUSE') {
      const existing = await probeExistingServer(PORT);
      if (existing) {
        console.log(`[CardDict] 端口 ${PORT} 已有 CardDict 服务在运行，直接复用。`);
        return { port: PORT, urls: [] };
      }
    }
    throw error;
  }
}

async function startVite() {
  const vite = await import('vite');
  const server = await vite.createServer({
    configFile: path.join(ROOT, 'vite.config.mjs'),
    server: { port: VITE_PORT, strictPort: true }
  });
  await server.listen();
  viteServer = server;
  const urls = server.resolvedUrls;
  const url =
    (urls && urls.local && urls.local[0]) ||
    (urls && urls.network && urls.network[0]) ||
    `http://localhost:${VITE_PORT}/`;
  console.log(`[CardDict] Vite 开发服务器已启动：${url}`);
  return url;
}

function startElectron(devServerUrl) {
  const electronPath = require('electron');
  const env = {
    ...process.env,
    CARDDICT_DEV_SERVER_URL: devServerUrl,
    CARDDICT_PORT: String(PORT)
  };
  electronChild = spawn(electronPath, ['.', '--dev'], {
    cwd: ROOT,
    env,
    stdio: 'inherit'
  });
  electronChild.on('error', (error) => {
    console.error('[CardDict] 无法启动 Electron：', error);
    shutdown(1);
  });
  electronChild.on('exit', (code, signal) => {
    electronChild = null;
    if (shuttingDown) return;
    if (signal) console.log(`[CardDict] Electron 已退出（${signal}）。`);
    else console.log(`[CardDict] Electron 已退出（代码 ${code}）。`);
    shutdown(typeof code === 'number' ? code : 0);
  });
}

async function shutdown(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  const force = setTimeout(() => process.exit(code), 4000);
  if (typeof force.unref === 'function') force.unref();

  if (electronChild && !electronChild.killed) {
    try {
      electronChild.kill();
    } catch {}
  }
  if (viteServer) {
    try {
      await viteServer.close();
    } catch {}
    viteServer = null;
  }
  if (lanServer) {
    try {
      await lanServer.stop();
    } catch {}
    lanServer = null;
  }
  process.exit(code);
}

async function main() {
  await startApiServer();
  const devServerUrl = await startVite();
  startElectron(devServerUrl);

  process.on('SIGINT', () => {
    shutdown(0);
  });
  process.on('SIGTERM', () => {
    shutdown(0);
  });
  process.on('exit', () => {
    if (electronChild && !electronChild.killed) {
      try {
        electronChild.kill();
      } catch {}
    }
  });
}

main().catch((error) => {
  console.error('[CardDict] 开发环境启动失败：', error && error.message ? error.message : error);
  shutdown(1);
});