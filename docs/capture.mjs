// Node 24+, Chrome. Capture the self-contained preview with fictional data.
import {spawn} from 'node:child_process';
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {once} from 'node:events';
import assert from 'node:assert/strict';

const profile=mkdtempSync(join(tmpdir(),'orbit-docs-'));
const preview=new URL('../leave-ops/Preview.html',import.meta.url).href;
const output=new URL('screenshots/',import.meta.url);
mkdirSync(output,{recursive:true});
const chrome=spawn(process.env.CHROME_BIN||'google-chrome',[
  '--headless','--disable-background-networking','--no-first-run','--remote-debugging-port=0',
  '--user-data-dir='+profile,'--window-size=1440,1200',preview
],{stdio:['ignore','ignore','inherit']});
let socket, next=0;
const pending=new Map();
async function until(test) {
  for(let i=0;i<100;i++) {
    const result=await test();
    if(result)return result;
    await wait(150);
  }
  throw Error('Browser did not reach the expected state');
}
function call(method,params={}) {
  const id=++next;
  return new Promise((resolve,reject)=>{
    pending.set(id,{resolve,reject});
    socket.send(JSON.stringify({id,method,params}));
  });
}
async function evaluate(expression){
  const data=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(data.exceptionDetails)throw Error(data.exceptionDetails.text);
  return data.result.value;
}
async function capture(name,height) {
  await call('Emulation.setDeviceMetricsOverride',{width:1440,height,deviceScaleFactor:1,mobile:false});
  await evaluate('document.fonts.ready.then(()=>true)');
  await wait(400);
  const {data}=await call('Page.captureScreenshot',{format:'png',fromSurface:true});
  const png=Buffer.from(data,'base64');
  assert.ok(png.length>20000);
  writeFileSync(new URL(name+'.png',output),png);
  console.log(name,png.length);
}
try{
  const port=await until(()=>{
    try{return parseInt(readFileSync(join(profile,'DevToolsActivePort'),'utf8'),10)}catch{return false}
  });
  const tab=await until(async()=>{
    const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    return pages.find(page=>page.type==='page'&&page.url===preview);
  });
  socket=new WebSocket(tab.webSocketDebuggerUrl);
  socket.onmessage=({data})=>{
    const {id,error,result}=JSON.parse(data);
    const item=pending.get(id);
    if(!item)return;
    pending.delete(id);
    if(error)item.reject(Error(error.message));else item.resolve(result);
  };
  await once(socket,'open');
  await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await until(()=>evaluate('document.querySelectorAll("#rows tr").length===6'));
  await capture('manager',1150);
  await evaluate('document.querySelector("#review").click()');
  await until(()=>evaluate('document.querySelector("#editor").open && !!document.querySelector("#details .warning")'));
  await capture('review',920);
  await evaluate(`document.querySelector('#close').click();
    const picker=document.querySelector('#user');
    picker.value='maya';picker.dispatchEvent(new Event('change'));`);
  await until(()=>evaluate('document.querySelectorAll("#rows tr").length===2 && !document.querySelector("#new").hidden'));
  await capture('employee',940);
} finally {
  socket?.close();
  if(chrome.exitCode===null && chrome.pid){
    const exit=once(chrome,'exit');chrome.kill();await exit;
  }
  rmSync(profile,{recursive:true,force:true,maxRetries:3});
}
