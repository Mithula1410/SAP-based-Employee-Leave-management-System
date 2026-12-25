'use strict';
const {DatabaseSync} = require('node:sqlite');
const odata=require('./odata');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {Problem,check,change,visible} = require('../lib/policy');
const {verify}=require('../lib/sap-checks');
const {simulatedRead}=require('../lib/sap-fixtures');
const {actors,seed}=require('./fixtures');
function createServer(filename=':memory:') {
  const db=new DatabaseSync(filename);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY, requestID TEXT REFERENCES requests(id),
      revision INTEGER, payload TEXT NOT NULL, UNIQUE(requestID,revision));`);
  function read(table) {
    return db.prepare('SELECT payload FROM '+table+' ORDER BY rowid').all().map(r=>JSON.parse(r.payload));
  }
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try { const result=work(); db.exec('COMMIT'); return result; }
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  function save(actor,action,input,receipt) {
    const {row,event}=change(actor,read('requests'),action,input);
    if(receipt) row.verification=event.verification=receipt;
    db.prepare('INSERT INTO requests VALUES (?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload')
      .run(row.ID,JSON.stringify(row));
    db.prepare('INSERT INTO events VALUES (?,?,?,?)').run(event.ID,row.ID,row.revision,JSON.stringify(event));
    return row;
  }
  transaction(()=>{if(!read('requests').length) seed(save)});
  const files={'/':'index.html','/index.html':'index.html','/worklist/index.html':'worklist/index.html','/worklist/main.js':'worklist/main.js','/style.css':'style.css','/main.js':'main.js'};
  const server=http.createServer(async(req,res)=>{
    const sap=req.url.startsWith(odata.root);
    if(sap)res.setHeader('OData-Version','4.0');
    const send=(status,value)=>{
      if(sap&&status>=400)value={error:{code:String(status),message:value.error}};
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify(value));
    };
    try {
      const host='127.0.0.1:'+server.address().port;
      check(req.headers.host===host && (!req.headers.origin || req.headers.origin==='http://'+host),'Invalid origin.',403);
      if(req.method==='GET' && Object.hasOwn(files,req.url)) {
        const file=files[req.url];
        const mime={html:'text/html',js:'text/javascript',css:'text/css'}[file.split('.')[1]];
        const body=fs.readFileSync(path.join(__dirname,'../app',file));
        res.writeHead(200,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store',
          'Content-Security-Policy':file==='worklist/index.html'?
            "default-src 'self' https://ui5.sap.com; script-src 'self' https://ui5.sap.com; style-src 'self' 'unsafe-inline' https://ui5.sap.com; img-src 'self' data: https://ui5.sap.com; font-src 'self' data: https://ui5.sap.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'":
            "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
        return res.end(file.endsWith('index.html')?body.toString().replace("<head>",'<head><meta name="local-demo">'):body);
      }
      if(req.url==='/demo' && req.method==='GET') return send(200,{users:actors.slice(0,2)});
      const url=new URL(req.url,'http://'+host);
      if(sap && req.method==='GET'){
        if(url.pathname===odata.root+'$metadata'){
          res.writeHead(200,{'Content-Type':'application/xml; charset=utf-8'});
          return res.end(odata.metadata);
        }
        if(url.pathname===odata.root)return send(200,{'@odata.context':'$metadata',value:[
          {name:'Requests',kind:'EntitySet',url:'Requests'}]});
      }
      const actor=actors.slice(0,2).find(a=>a.ID===req.headers['x-demo-user']);
      check(actor,'Choose a demo identity.',401);
      if(req.url==='/api' && req.method==='GET') {
        return send(200,{profile:actor,requests:read('requests').filter(r=>visible(actor,r)),
          events:read('events').filter(r=>visible(actor,r))});
      }
      if(sap&&req.method==='GET'&&url.pathname===odata.root+'Requests')
        return send(200,odata.readPage(url,actor,read('requests')));
      const endpoint=sap?req.url.slice(odata.root.length):req.url.slice(5);
      check(req.method==='POST' && (sap?odata.actions.includes(endpoint):/^\/api\/(submit|approve|reject|withdraw|revise|comment|reset)$/.test(req.url)),'Not found.',404);
      check(req.headers['content-type']?.split(';')[0]==='application/json','Send JSON.',415);
      let raw='';
      req.setEncoding('utf8');
      for await(const chunk of req){raw+=chunk;check(raw.length<=4096,'Too large.',413)}
      let input;
      try {input=JSON.parse(raw)} catch {throw new Problem(400,'Invalid JSON.')}
      check(input && typeof input==='object' && !Array.isArray(input),'Invalid request.');
      const action=endpoint;
      if(action==='reset') {
        transaction(()=>{db.exec('DELETE FROM events; DELETE FROM requests;');seed(save)});
        return send(200,{reset:true});
      }
      let receipt;
      if(action==='approve') {
        const {row}=change(actor,read('requests'),action,input);
        receipt='Simulation · '+await verify(row,'00001001',simulatedRead('00001001'));
      }
      const saved=transaction(()=>save(actor,action,input,receipt));
      return send(200,sap?{'@odata.context':'$metadata#Requests/$entity',...saved}:saved);
    }catch(e) {
      if(!(e instanceof Problem)) console.error(e);
      send(e.status||500,{error:e instanceof Problem?e.message:'Unable to save changes.'});
    }
  });
  server.on('close',()=>db.close());
  return server;
}
if(require.main===module) {
  const port=Number(process.env.PORT||4317);
  createServer(path.join(__dirname,'demo.sqlite')).listen(port,'127.0.0.1',()=>{
    console.log('Leave Operations ready at http://127.0.0.1:'+port);
  });
}
module.exports={createServer};