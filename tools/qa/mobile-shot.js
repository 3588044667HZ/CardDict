const fs=require('fs');
const url=process.argv[2];
const out=process.argv[3];
(async()=>{
  const ws=new WebSocket(url);
  await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej});
  let id=0; const pending=new Map();
  ws.onmessage=(e)=>{const m=JSON.parse(e.data); if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}};
  const send=(method,params={})=>new Promise(res=>{const i=++id;pending.set(i,res);ws.send(JSON.stringify({id:i,method,params}))});
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await new Promise(r=>setTimeout(r,500));
  const r=await send('Runtime.evaluate',{expression:`(() => { const s=document.querySelector('.sidebar'); const cs=s?getComputedStyle(s):null; return { width:innerWidth, height:innerHeight, sidebar: s?{position:cs.position,width:cs.width,height:cs.height,bottom:cs.bottom}:null, topbar: !!document.querySelector('.topbar'), cards:[...document.querySelectorAll('.card')].length, href:location.href, overflowX:document.documentElement.scrollWidth>innerWidth }; })()`,returnByValue:true});
  console.log(JSON.stringify(r.result.result.value,null,2));
  const shot=await send('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(out,Buffer.from(shot.result.data,'base64'));
  console.log('saved',out);
  ws.close();
})().catch(e=>{console.error(e);process.exit(1)});
