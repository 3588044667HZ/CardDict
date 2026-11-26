'use strict';

const fs = require('fs');
const path = require('path');

const { createServer } = require('../src/server/index.js');
const pkg = require('../package.json');

const ROOT = path.resolve(__dirname, '..');

async function main() {
  const lan = createServer({
    name: 'CardDict',
    version: pkg.version,
    rendererDir: path.join(ROOT, 'src', 'renderer', 'dist'),
    dictDir: path.join(ROOT, 'resources', 'dicts'),
    oxfordDir: path.join(ROOT, 'resources', 'oxford'),
    licensePath: path.join(ROOT, 'LICENSE')
  });

  let info;
  try {
    info = await lan.start();
  } catch (error) {
    console.error(`[CardDict] ${error && error.message ? error.message : error}`);
    process.exitCode = 1;
    return;
  }

  console.log('');
  console.log(`CardDict ${info.version} 局域网词典服务`);
  console.log(`  本机访问：http://127.0.0.1:${info.port}/`);
  if (info.urls.length > 0) {
    for (const url of info.urls) console.log(`  局域网访问：${url}/`);
  } else {
    console.log('  局域网访问：未检测到可用的 IPv4 网卡地址');
  }
  console.log(`  数据目录：${info.dataDir}`);
  console.log(`  词典目录：${info.dictDir}`);
  if (!fs.existsSync(info.rendererDir)) {
    console.log('');
    console.log('提示：尚未找到已构建的前端目录，网页将暂时不可用。');
    console.log('      请先运行 npm run build:renderer，或使用 npm run dev 进行开发。');
  }
  console.log('');
  console.log('安全提示：此服务未启用身份验证，同一局域网内的任何设备均可访问。');
  console.log('          请仅在可信网络中使用，并按 Ctrl+C 停止服务。');
  console.log('');

  let stopping = false;
  const shutdown = async (signal) => {
    if (stopping) return;
    stopping = true;
    console.log(`\n[CardDict] 收到 ${signal}，正在关闭局域网服务...`);
    try {
      await lan.stop();
    } catch {}
    process.exit(0);
  };
  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });
}

main().catch((error) => {
  console.error('[CardDict] 启动失败：', error);
  process.exit(1);
});