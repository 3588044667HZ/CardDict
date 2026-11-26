'use strict';

const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const path = require('path');

const { DataStore } = require('../core/store.js');
const { DictionaryService } = require('../core/dictionary-service.js');

const DEFAULT_PORT = 8765;
const DEFAULT_HOST = '0.0.0.0';
const MAX_BODY_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_WORDS = 20000;
const WARNING =
  '此服务未启用身份验证，同一局域网内的任何设备均可访问词库、生词本与设置。请仅在可信网络中使用。';

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.bmp': 'image/bmp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.eot': 'application/vnd.ms-fontobject',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf'
});

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function defaultDataDir() {
  if (process.env.CARDDICT_DATA_DIR) return path.resolve(process.env.CARDDICT_DATA_DIR);
  const home = os.homedir();
  if (process.platform === 'win32') {
    return path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'CardDict');
  }
  if (process.platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', 'CardDict');
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), 'CardDict');
}

function resolvePort(value) {
  const raw =
    value === undefined || value === null || value === '' ? process.env.CARDDICT_PORT : value;
  if (raw === undefined || raw === null || raw === '') return DEFAULT_PORT;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `无效的端口 ${raw}。请设置 CARDDICT_PORT 为 1-65535 之间的整数，或移除该环境变量使用默认端口 ${DEFAULT_PORT}。`
    );
  }
  return port;
}

function isLanAddress(address) {
  const parts = String(address || '').split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  if (parts[0] === 10) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  return false;
}

function lanUrls(port) {
  const seen = new Set();
  const urls = [];
  let interfaces;
  try {
    interfaces = os.networkInterfaces();
  } catch {
    return urls;
  }
  for (const addresses of Object.values(interfaces)) {
    for (const address of addresses || []) {
      const family = typeof address.family === 'string' ? address.family : String(address.family);
      if (family !== 'IPv4' && family !== '4') continue;
      if (address.internal) continue;
      if (!address.address || seen.has(address.address)) continue;
      if (!isLanAddress(address.address)) continue;
      seen.add(address.address);
      urls.push(`http://${address.address}:${port}`);
    }
  }
  const rank = (url) => {
    const host = url.replace(/^http:\/\//, '').split(':')[0];
    const first = Number(host.split('.')[0]);
    if (first === 192) return 0;
    if (first === 10) return 1;
    if (first === 172) return 2;
    return 3;
  };
  return urls.sort((a, b) => rank(a) - rank(b));
}

function isInside(root, target) {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function readRawBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) {
        settled = true;
        reject(httpError(413, `请求体过大（上限 ${Math.round(limit / 1024 / 1024)} MB）`));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
  });
}

async function readJsonBody(req) {
  const raw = await readRawBody(req, MAX_BODY_BYTES);
  if (raw.length === 0) throw httpError(400, '请求体不能为空');
  let parsed;
  try {
    parsed = JSON.parse(raw.toString('utf8'));
  } catch {
    throw httpError(400, '请求体必须是有效的 JSON');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw httpError(400, '请求体必须是 JSON 对象或数组');
  }
  return parsed;
}

function sendJson(res, statusCode, payload) {
  if (res.writableEnded) return;
  const body = Buffer.from(JSON.stringify(payload === undefined ? null : payload), 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  if (res.req && res.req.method === 'HEAD') res.end();
  else res.end(body);
}

function sendText(res, statusCode, text) {
  if (res.writableEnded) return;
  const body = Buffer.from(String(text), 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  if (res.req && res.req.method === 'HEAD') res.end();
  else res.end(body);
}

function portError(error, port) {
  if (error && error.code === 'EADDRINUSE') {
    const wrapped = new Error(
      `无法启动 CardDict 局域网服务：端口 ${port} 已被占用。请关闭占用该端口的程序，或设置 CARDDICT_PORT 使用其他端口。`
    );
    wrapped.code = 'EADDRINUSE';
    wrapped.port = port;
    wrapped.cause = error;
    return wrapped;
  }
  if (error && error.code === 'EACCES') {
    const wrapped = new Error(
      `无法启动 CardDict 局域网服务：没有权限监听端口 ${port}。请改用 1024 以上的端口。`
    );
    wrapped.code = 'EACCES';
    wrapped.port = port;
    wrapped.cause = error;
    return wrapped;
  }
  const wrapped = new Error(
    `无法启动 CardDict 局域网服务：${error && error.message ? error.message : '未知错误'}`
  );
  wrapped.code = error && error.code;
  wrapped.port = port;
  wrapped.cause = error;
  return wrapped;
}

function decodeWord(value) {
  let word;
  try {
    word = decodeURIComponent(value || '');
  } catch {
    throw httpError(400, '无效的单词编码');
  }
  word = word.replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!word) throw httpError(400, '缺少单词');
  return word;
}

function createServer(options = {}) {
  const name =
    typeof options.name === 'string' && options.name.trim() ? options.name.trim() : 'CardDict';
  const version =
    typeof options.version === 'string' && options.version ? options.version : '0.0.0';
  const host =
    typeof options.host === 'string' && options.host.trim() ? options.host.trim() : DEFAULT_HOST;
  const port = resolvePort(options.port);
  const dictDir = path.resolve(
    options.dictDir || path.join(__dirname, '..', '..', 'resources', 'dicts')
  );
  const oxfordDir = path.resolve(
    options.oxfordDir || path.join(__dirname, '..', '..', 'resources', 'oxford')
  );
  const dataDir = path.resolve(options.dataDir || defaultDataDir());
  const rendererDir =
    options.rendererDir === null
      ? null
      : path.resolve(options.rendererDir || path.join(__dirname, '..', 'renderer', 'dist'));
  const licensePath =
    options.licensePath === null
      ? null
      : path.resolve(options.licensePath || path.join(__dirname, '..', '..', 'LICENSE'));
  const electron =
    typeof options.electron === 'string' && options.electron ? options.electron : null;
  const chrome =
    typeof options.chrome === 'string' && options.chrome ? options.chrome : null;
  const isPackaged = Boolean(options.isPackaged);

  const store = options.store instanceof DataStore ? options.store : new DataStore(dataDir);
  const service =
    options.service || new DictionaryService({ dictDir, oxfordDir, store });

  let actualPort = null;
  let urls = [];
  let startedAt = null;

  function serverSummary() {
    const currentPort = actualPort || port;
    return {
      port: currentPort,
      host,
      urls: urls.slice(),
      auth: false,
      warning: WARNING,
      localUrl: `http://127.0.0.1:${currentPort}`
    };
  }

  function getInfo() {
    return {
      name,
      version,
      electron,
      chrome,
      node: process.versions.node,
      platform: process.platform,
      isPackaged,
      port: actualPort || port,
      host,
      urls: urls.slice(),
      auth: false,
      warning: WARNING,
      localUrl: `http://127.0.0.1:${actualPort || port}`,
      dataDir,
      dictDir,
      oxfordDir,
      rendererDir,
      licensePath
    };
  }

  function appInfo() {
    const info = {
      name,
      version,
      node: process.versions.node,
      platform: process.platform,
      isPackaged,
      server: serverSummary()
    };
    if (electron) info.electron = electron;
    if (chrome) info.chrome = chrome;
    return info;
  }

  async function serveStatic(req, res, pathname) {
    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      sendText(res, 405, 'Method Not Allowed');
      return;
    }
    if (!rendererDir) {
      sendText(res, 503, '前端目录未配置，无法提供页面。');
      return;
    }
    let rootStat;
    try {
      rootStat = await fsp.stat(rendererDir);
    } catch {
      rootStat = null;
    }
    if (!rootStat || !rootStat.isDirectory()) {
      sendText(
        res,
        503,
        '前端尚未构建，暂时无法提供页面。请先运行 npm run build:renderer，或使用 npm run dev 进行开发。'
      );
      return;
    }

    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      sendText(res, 400, '无效的资源路径');
      return;
    }
    if (decoded.includes('\0')) {
      sendText(res, 400, '无效的资源路径');
      return;
    }
    if (!decoded.startsWith('/') && !decoded.startsWith('\\')) decoded = `/${decoded}`;
    const candidate = path.resolve(rendererDir, `.${decoded}`);
    if (!isInside(rendererDir, candidate)) {
      sendText(res, 404, '未找到资源');
      return;
    }

    let filePath = candidate;
    let stat = null;
    try {
      stat = await fsp.stat(filePath);
    } catch {
      stat = null;
    }
    if (stat && stat.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
      try {
        stat = await fsp.stat(filePath);
      } catch {
        stat = null;
      }
    }
    if (!stat || !stat.isFile()) {
      if (path.extname(decoded)) {
        sendText(res, 404, '未找到资源');
        return;
      }
      const fallback = path.join(rendererDir, 'index.html');
      try {
        stat = await fsp.stat(fallback);
      } catch {
        stat = null;
      }
      if (!stat || !stat.isFile()) {
        sendText(res, 404, '未找到资源');
        return;
      }
      filePath = fallback;
    }

    try {
      const realRoot = await fsp.realpath(rendererDir);
      const realFile = await fsp.realpath(filePath);
      if (!isInside(realRoot, realFile)) {
        sendText(res, 404, '未找到资源');
        return;
      }
    } catch {
      sendText(res, 404, '未找到资源');
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    const relative = path.relative(rendererDir, filePath).split(path.sep).join('/');
    const isIndex = path.basename(filePath) === 'index.html';
    const cacheControl = isIndex
      ? 'no-cache'
      : relative.startsWith('assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache';
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[extension] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff'
    });
    if (method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (res.headersSent) res.destroy();
      else sendText(res, 500, '读取资源失败');
    });
    stream.pipe(res);
  }

  function publicSource(source) {
    const clone = { ...source };
    delete clone.path;
    if (source.path) clone.fileName = path.basename(source.path);
    if (Array.isArray(source.layers)) {
      clone.layers = source.layers.map((layer) => {
        const item = { ...layer };
        delete item.path;
        if (layer.path) item.fileName = path.basename(layer.path);
        return item;
      });
    }
    return clone;
  }

  function publicSources() {
    return service.sourceStatuses().map(publicSource);
  }

  async function handleApi(req, res, url) {
    const method = (req.method || 'GET').toUpperCase();
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const segments = pathname.split('/').filter(Boolean);
    const tail = segments.slice(1);

    if (method === 'GET' && tail.length === 1 && tail[0] === 'health') {
      sendJson(res, 200, {
        ok: true,
        name,
        version,
        port: actualPort || port,
        host,
        auth: false,
        uptime: startedAt ? Date.now() - startedAt : 0
      });
      return;
    }

    if (method === 'GET' && tail.length === 1 && tail[0] === 'app-info') {
      sendJson(res, 200, appInfo());
      return;
    }

    if (method === 'GET' && tail.length === 1 && tail[0] === 'server-info') {
      sendJson(res, 200, { name, version, ...serverSummary() });
      return;
    }

    if (tail[0] === 'sources') {
      if (method === 'GET' && tail.length === 1) {
        try {
          service.scheduleOxfordLoad();
        } catch {}
        sendJson(res, 200, publicSources());
        return;
      }
      if (method === 'POST' && tail.length === 2 && tail[1] === 'refresh') {
        service.refreshSources();
        try {
          service.scheduleOxfordLoad();
        } catch {}
        sendJson(res, 200, publicSources());
        return;
      }
    }

    if (method === 'GET' && tail.length === 1 && tail[0] === 'home') {
      const data = await service.getHomeData();
      sendJson(res, 200, { ...data, sources: publicSources() });
      return;
    }

    if (method === 'GET' && tail.length === 1 && tail[0] === 'random-word') {
      sendJson(res, 200, service.getRandomWord());
      return;
    }

    if (method === 'GET' && tail.length === 1 && tail[0] === 'suggest') {
      const query = String(url.searchParams.get('q') || '').slice(0, 80);
      if (!query.trim()) {
        sendJson(res, 200, []);
        return;
      }
      const settings = store.getSettings();
      const suggestions = await service.suggest(query, { zh: settings.suggestionsZh });
      sendJson(res, 200, suggestions);
      return;
    }

    if (method === 'GET' && tail.length === 2 && tail[0] === 'word') {
      const word = decodeWord(tail[1]);
      const detail = await service.buildDetail(word);
      sendJson(res, 200, detail);
      return;
    }

    if (tail[0] === 'wordbook') {
      if (method === 'GET' && tail.length === 1) {
        sendJson(res, 200, { words: store.getWordbook(), stats: store.getWordbookStats() });
        return;
      }
      if (method === 'POST' && tail.length === 1) {
        const body = await readJsonBody(req);
        const word = typeof body.word === 'string' ? body.word : '';
        if (!word.trim()) throw httpError(400, '缺少单词');
        const gloss = typeof body.gloss === 'string' ? body.gloss : '';
        const result = store.addWord(word, gloss);
        sendJson(res, 200, { result, stats: store.getWordbookStats() });
        return;
      }
      if (method === 'GET' && tail.length === 2 && tail[1] === 'export') {
        const stamp = new Date().toISOString().slice(0, 10);
        const payload = Buffer.from(
          `${JSON.stringify(store.exportWordbook(), null, 2)}\n`,
          'utf8'
        );
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="CardDict-wordbook-${stamp}.json"`,
          'Content-Length': payload.length,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff'
        });
        res.end(payload);
        return;
      }
      if (method === 'POST' && tail.length === 2 && tail[1] === 'restore') {
        const body = await readJsonBody(req);
        const result = store.restoreWord({
          word: typeof body.word === 'string' ? body.word : '',
          gloss: typeof body.gloss === 'string' ? body.gloss : '',
          addedAt: typeof body.addedAt === 'string' ? body.addedAt : '',
          learnedAt: typeof body.learnedAt === 'string' ? body.learnedAt : ''
        });
        sendJson(res, 200, { result, stats: store.getWordbookStats() });
        return;
      }
      if (method === 'POST' && tail.length === 2 && tail[1] === 'import') {
        const body = await readJsonBody(req);
        const words = Array.isArray(body) ? body : Array.isArray(body.words) ? body.words : null;
        if (!words) throw httpError(400, '文件中没有可导入的 words 数组');
        if (words.length > MAX_IMPORT_WORDS) {
          throw httpError(400, `文件包含过多词条（上限 ${MAX_IMPORT_WORDS}）`);
        }
        const counts = store.addMany(words);
        sendJson(res, 200, { imported: true, ...counts, stats: store.getWordbookStats() });
        return;
      }
      if (method === 'DELETE' && tail.length === 2) {
        const word = decodeWord(tail[1]);
        const result = store.removeWord(word);
        sendJson(res, 200, { result, stats: store.getWordbookStats() });
        return;
      }
      if (method === 'POST' && tail.length === 3 && tail[2] === 'learned') {
        const word = decodeWord(tail[1]);
        const body = await readJsonBody(req);
        const learned = typeof body.learned === 'boolean' ? body.learned : undefined;
        const result = store.setLearned(word, learned);
        sendJson(res, 200, { result, stats: store.getWordbookStats() });
        return;
      }
    }

    if (tail[0] === 'history' && tail.length === 1) {
      if (method === 'GET') {
        sendJson(res, 200, store.getHistory());
        return;
      }
      if (method === 'DELETE') {
        sendJson(res, 200, store.clearHistory());
        return;
      }
    }

    if (tail[0] === 'settings' && tail.length === 1) {
      if (method === 'GET') {
        sendJson(res, 200, store.getSettings());
        return;
      }
      if (method === 'PATCH') {
        const body = await readJsonBody(req);
        const patch = body.patch && typeof body.patch === 'object' ? body.patch : body;
        sendJson(res, 200, store.updateSettings(patch));
        return;
      }
    }

    if (method === 'GET' && tail.length === 1 && tail[0] === 'license') {
      if (!licensePath) {
        sendJson(res, 200, { text: '' });
        return;
      }
      try {
        const text = await fsp.readFile(licensePath, 'utf8');
        sendJson(res, 200, { text });
      } catch (error) {
        if (error && error.code === 'ENOENT') throw httpError(404, '未找到许可证文件');
        throw httpError(500, '无法读取许可证文件');
      }
      return;
    }

    sendJson(res, 404, { error: '未找到接口' });
  }

  async function handleRequest(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    let url;
    try {
      url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      sendJson(res, 400, { error: '无效的请求地址' });
      return;
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      try {
        await handleApi(req, res, url);
      } catch (error) {
        const status = Number(error && error.statusCode) || 500;
        if (status >= 500) console.error('[carddict-server]', error);
        if (!res.headersSent) {
          if (status === 413) res.shouldKeepAlive = false;
          sendJson(res, status, {
            error: error && error.message ? error.message : '服务器内部错误'
          });
        } else {
          res.destroy();
        }
      }
      return;
    }
    try {
      await serveStatic(req, res, url.pathname);
    } catch (error) {
      console.error('[carddict-server]', error);
      if (!res.headersSent) sendText(res, 500, '服务器内部错误');
      else res.destroy();
    }
  }

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((error) => {
      console.error('[carddict-server]', error);
      if (!res.headersSent) sendJson(res, 500, { error: '服务器内部错误' });
      else res.destroy();
    });
  });

  function start() {
    if (server.listening) return Promise.resolve(getInfo());
    return new Promise((resolve, reject) => {
      const onError = (error) => {
        server.removeListener('listening', onListening);
        reject(portError(error, port));
      };
      const onListening = () => {
        server.removeListener('error', onError);
        const address = server.address();
        actualPort = address && typeof address === 'object' ? address.port : port;
        urls = lanUrls(actualPort);
        startedAt = Date.now();
        resolve(getInfo());
      };
      server.once('error', onError);
      server.once('listening', onListening);
      try {
        server.listen(port, host);
      } catch (error) {
        server.removeListener('error', onError);
        server.removeListener('listening', onListening);
        reject(portError(error, port));
      }
    });
  }

  function stop() {
    if (!server.listening) return Promise.resolve();
    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        try {
          if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
        } catch {}
      }, 1500);
      if (typeof timer.unref === 'function') timer.unref();
      server.close(() => finish());
      try {
        if (typeof server.closeIdleConnections === 'function') server.closeIdleConnections();
      } catch {}
    });
  }

  return {
    server,
    service,
    store,
    name,
    version,
    host,
    port,
    dataDir,
    dictDir,
    oxfordDir,
    rendererDir,
    licensePath,
    start,
    stop,
    getInfo,
    get urls() {
      return urls.slice();
    },
    get listening() {
      return server.listening;
    }
  };
}

module.exports = {
  createServer,
  defaultDataDir,
  MAX_BODY_BYTES,
  MAX_IMPORT_WORDS,
  DEFAULT_PORT,
  DEFAULT_HOST,
  WARNING
};