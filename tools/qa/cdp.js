const fs = require('fs');
const url = process.argv[2];
const mode = process.argv[3];
const arg = process.argv[4];
(async () => {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let nextId = 1;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  };
  function send(method, params = {}) {
    const id = nextId++;
    return new Promise((resolve) => { pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
  }
  async function evaluate(expression) {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return res.result && res.result.result ? res.result.result.value : res;
  }
  if (mode === 'eval') {
    console.log(await evaluate(arg));
  } else if (mode === 'search') {
    await evaluate(`(() => { const i = document.querySelector('#search-input'); i.focus(); i.value = ${JSON.stringify(arg)}; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await new Promise(r => setTimeout(r, 700));
    console.log('SUGGESTIONS:', await evaluate(`(() => { const s = document.querySelector('#suggestions'); return s ? s.innerText : ''; })()`));
    await evaluate(`(() => { const i = document.querySelector('#search-input'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true })); return true; })()`);
    await new Promise(r => setTimeout(r, 2500));
    console.log(await evaluate(`document.body.innerText.slice(0, 3000)`));
  } else if (mode === 'screenshot') {
    await send('Page.enable');
    const res = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(arg, Buffer.from(res.result.data, 'base64'));
    console.log('saved', arg);
  } else if (mode === 'click') {
    console.log(await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(arg)}); if (!el) return 'NOT_FOUND'; el.click(); return 'clicked'; })()`));
    await new Promise(r => setTimeout(r, 1500));
    console.log(await evaluate(`document.body.innerText.slice(0, 2000)`));
  }
  ws.close();
})().catch((error) => { console.error(error); process.exit(1); });
