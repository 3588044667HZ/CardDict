'use strict';

const { app, BrowserWindow, dialog, Menu, session } = require('electron');
const fs = require('fs');
const path = require('path');
const { createServer } = require('../server/index.js');

app.setName('CardDict');

const gotLock = app.requestSingleInstanceLock();

let mainWindow = null;
let lanServer = null;
let resourcePaths = null;
let startupUrl = null;
let windowAllowedOrigins = new Set();
let quitting = false;

function projectRoot() {
  return path.join(__dirname, '..', '..');
}

function resolvePaths() {
  const root = projectRoot();
  return {
    dictDir: app.isPackaged
      ? path.join(process.resourcesPath, 'dicts')
      : path.join(root, 'resources', 'dicts'),
    oxfordDir: app.isPackaged
      ? path.join(process.resourcesPath, 'oxford')
      : path.join(root, 'resources', 'oxford'),
    assetsDir: path.join(root, 'assets'),
    rendererDir: app.isPackaged
      ? path.join(process.resourcesPath, 'renderer')
      : path.join(app.getAppPath(), 'src', 'renderer', 'dist'),
    licensePath: path.join(app.getAppPath(), 'LICENSE')
  };
}

function readDevServerUrl() {
  const raw = process.env.CARDDICT_DEV_SERVER_URL;
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      console.warn('[CardDict] CARDDICT_DEV_SERVER_URL 不是 http(s) 地址，已忽略。');
      return null;
    }
    return url.toString();
  } catch {
    console.warn('[CardDict] CARDDICT_DEV_SERVER_URL 无效，已忽略。');
    return null;
  }
}

async function probeExistingCardDictServer(port) {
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

function scheduleWarm() {
  if (!lanServer) return;
  setTimeout(() => {
    if (!lanServer) return;
    try {
      const task = lanServer.service.scheduleOxfordLoad();
      if (task && typeof task.catch === 'function') task.catch(() => {});
    } catch {}
    lanServer.service.warm().catch(() => {});
  }, 900);
}

function createWindow(url, allowedOrigins) {
  const iconPath = path.join(resourcePaths.assetsDir, 'icon.png');
  windowAllowedOrigins = allowedOrigins;
  startupUrl = url;

  mainWindow = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 980,
    minHeight: 660,
    show: false,
    backgroundColor: '#f4f5f7',
    title: '卡片词典 CardDict',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  Menu.setApplicationMenu(null);

  mainWindow.loadURL(url).catch((error) => {
    console.error('[CardDict] 页面加载失败：', error && error.message ? error.message : error);
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const origin = new URL(targetUrl).origin;
      if (windowAllowedOrigins.has(origin)) return;
    } catch {}
    event.preventDefault();
  });
  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }
}

async function startLanServer() {
  resourcePaths = resolvePaths();
  const devUrl = readDevServerUrl();
  const plannedPort = Number(process.env.CARDDICT_PORT) || 8765;

  lanServer = createServer({
    name: 'CardDict',
    version: app.getVersion(),
    port: process.env.CARDDICT_PORT,
    rendererDir: resourcePaths.rendererDir,
    dictDir: resourcePaths.dictDir,
    oxfordDir: resourcePaths.oxfordDir,
    dataDir: app.getPath('userData'),
    licensePath: resourcePaths.licensePath,
    isPackaged: app.isPackaged,
    electron: process.versions.electron,
    chrome: process.versions.chrome
  });

  let info;
  try {
    info = await lanServer.start();
    console.log(`[CardDict] 局域网服务已启动：http://127.0.0.1:${info.port}`);
    if (info.urls.length > 0) {
      console.log(`[CardDict] 局域网地址：${info.urls.join('  ')}`);
    }
    console.log(`[CardDict] ${info.warning}`);
  } catch (error) {
    if (devUrl && error && error.code === 'EADDRINUSE') {
      const existing = await probeExistingCardDictServer(error.port || plannedPort);
      if (existing) {
        console.log('[CardDict] 检测到开发环境已运行的 CardDict 局域网服务，直接复用。');
        lanServer = null;
        info = { port: existing.port || error.port || plannedPort, urls: [] };
      } else {
        throw error;
      }
    } else {
      throw error;
    }
  }

  const serverOrigin = `http://127.0.0.1:${info.port}`;
  const loadUrl = devUrl || `${serverOrigin}/`;
  const allowedOrigins = new Set([serverOrigin]);
  if (devUrl) {
    try {
      allowedOrigins.add(new URL(devUrl).origin);
    } catch {}
  }
  createWindow(loadUrl, allowedOrigins);
  scheduleWarm();
  return info;
}

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      callback(false);
    });
    session.defaultSession.setPermissionCheckHandler(() => false);
    Menu.setApplicationMenu(null);

    try {
      await startLanServer();
    } catch (error) {
      const message = error && error.message ? error.message : String(error);
      console.error('[CardDict] 启动失败：', error);
      dialog.showErrorBox('CardDict 启动失败', message);
      app.quit();
      return;
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0 && startupUrl) {
        createWindow(startupUrl, windowAllowedOrigins);
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('will-quit', (event) => {
    if (!lanServer || quitting) return;
    event.preventDefault();
    quitting = true;
    const server = lanServer;
    lanServer = null;
    Promise.resolve(server.stop())
      .catch(() => {})
      .finally(() => {
        app.quit();
      });
  });
}