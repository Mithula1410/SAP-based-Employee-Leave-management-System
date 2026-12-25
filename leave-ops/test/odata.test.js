const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {createServer}=require('../local/server');
const dispatch=require('./transport');
const {root,readPage}=require('../local/odata');
test('SAPUI5 routes, EDMX, scoped V4 reads, approvals and stale decisions',async t=>{
  const server=createServer().listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const call=(path,user='arjun',payload)=>dispatch(server,base+path,{
    headers:{'x-demo-user':user,'content-type':'application/json; charset=utf-8'},
    method:payload?'POST':'GET',body:payload?JSON.stringify(payload):undefined});
  const html=await (await call('/worklist/index.html')).text();
  assert.match(html,/local-demo/);
  assert.match(html,/ui5.sap.com/);
  assert.match(await (await call('/worklist/main.js')).text(),/sap\/m\/Table/);
  const meta=await call(root+'$metadata');
  assert.equal(meta.headers.get('OData-Version'),'4.0');
  assert.match(await meta.text(),/ActionImport Name="approve"/);
  const mine=await (await call(root+'Requests?$count=true&$top=1','maya')).json();
  assert.equal(mine['@odata.count'],2);assert.equal(mine.value.length,1);
  const row=mine.value[0];
  assert.equal(row.owner,'maya');
  const data={ID:row.ID,revision:row.revision,note:'Dev covers release.'};
  assert.equal((await call(root+'approve','maya',data)).status,403);
  assert.equal((await call(root+'Requests?$filter=true')).status,400);
  assert.equal((await call(root+'reset','arjun',{})).status,404);
  const approved=await (await call(root+'approve','arjun',data)).json();
  assert.equal(approved.status,'Approved');
  assert.match(approved.verification,/Simulation/);
  const stale=await call(root+'reject','arjun',data);
  assert.equal(stale.status,409);
  assert.match((await stale.json()).error.message,/changed/);
  const state=await (await call('/api','maya')).json();
  assert.equal(state.requests.find(r=>r.ID===row.ID).status,'Approved');
  assert.equal(state.events.filter(e=>e.requestID===row.ID).length,2);
});
test('continuations do not leak another employee’s records',()=>{
  const rows=Array.from({length:203},(_,i)=>({owner:i%2?'other':'user',ID:i}));
  const actor={ID:'user'},url=new URL('http://localhost'+root+'Requests');
  const a=readPage(url,actor,rows);
  const b=readPage(new URL(a['@odata.nextLink'],url),actor,rows);
  assert.equal(a.value.length,100);assert.deepEqual(b.value.map(r=>r.ID),[200,202]);
});