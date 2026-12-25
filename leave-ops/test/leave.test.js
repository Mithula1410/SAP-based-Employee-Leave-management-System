const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('../local/server');
const {change,daysBetween,balance}=require('../lib/policy');
const {once}=require('node:events');
const {mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const person={ID:'maya',team:'Product',displayName:'Maya Sen',allowance:5,reviewer:'arjun'};
const input={kind:'Annual',startsOn:'2030-01-04',endsOn:'2030-01-07'};
const now=new Date('2029-01-01');
const submit=(rows=[],fields={})=>change(person,rows,'submit',{...input,...fields},now).row;
test('Friday through Monday reserves two days',()=>{
  const row=submit();
  assert.equal(row.units,2);
  assert.equal(balance(person,[row],2030).available,3);
});
for(const [label,fields] of Object.entries({
  weekend:{startsOn:'2030-01-05',endsOn:'2030-01-06'},
  reversed:{endsOn:'2030-01-01'},invalid:{startsOn:'2030-02-30'},
  past:{startsOn:'2028-01-01',endsOn:'2028-01-02'},crossYear:{endsOn:'2031-01-01'},
  allowance:{endsOn:'2030-01-31'},unknown:{kind:'Other'},length:{reason:'x'.repeat(241)}
})) test('reject '+label,()=>assert.throws(()=>submit([],fields)));
test('prevents overlap and duplicate reservation',()=>assert.throws(()=>submit([submit()]),/overlap/));
test('withdrawal releases balance',()=>{
  const row=submit();
  const result=change(person,[row],'withdraw',row).row;
  assert.equal(balance(person,[result],2030).available,5);
  assert.equal(submit([result]).status,'Pending');
});
test('edit replaces the existing reservation and cannot claim another employee',()=>{
  const first=submit();
  const updated=change(person,[first],'revise',{...first,owner:'other',endsOn:'2030-01-10'},now).row;
  assert.equal(updated.owner,person.ID);
  assert.equal(updated.units,5);
  assert.equal(balance(person,[updated],2030).available,0);
  assert.equal(updated.ID,first.ID);
  assert.throws(()=>change(person,[updated],'revise',{...updated,endsOn:'2030-01-11'},now),/Insufficient/);
});
test('unassigned reviewer cannot read or join a conversation',()=>{
  const first=submit();
  assert.throws(()=>change({ID:'other',manager:true},[first],'comment',{...first,note:'Hi'},now),/not found/);
});
test('single workday',()=>assert.equal(daysBetween('2030-01-04','2030-01-04').length,1));
test('manager cannot approve own request or another team member outside assignment',()=>{
  const row=submit();
  assert.throws(()=>change({...person,manager:true},[row],'approve',row),/different user/);
  assert.throws(()=>change({ID:'other',manager:true},[row],'approve',row),/not found/);
});
test('Request handler permissions, competing decisions, audit, restart and reset',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'leave-ops-'));
  let server,base;
  const fetch=(url,options)=>require('./transport')(server,url,options);
  async function boot(){
    server=createServer(join(dir,'test.sqlite')).listen(0,'127.0.0.1');
    await once(server,'listening');
    base='http://127.0.0.1:'+server.address().port;
  }
  async function close(){await new Promise(resolve=>server.close(resolve))}
  t.after(async()=>{if(server?.listening) await close();rmSync(dir,{recursive:true,force:true})});
  await boot();
  async function request(user,action='',body={},code=200) {
    const response=await fetch(base+'/api'+(action?'/'+action:''),{method:action?'POST':'GET',
      headers:{'x-demo-user':user,'Content-Type':'application/json'},body:action?JSON.stringify(body):undefined});
    const data=await response.json();
    if(code)assert.equal(response.status,code,JSON.stringify(data.error));
    return code?data:response.status;
  }
  assert.match(await (await fetch(base)).text(),/local-demo/);
  await request('unknown','',{},401);
  const employee=await request('maya');
  assert.equal(employee.requests.length,2);
  assert.ok(employee.events.every(e=>e.owner==='maya'));
  const own=employee.requests.find(r=>r.status==='Pending');
  const key={ID:own.ID,revision:1};
  await request('maya','approve',key,403);
  await request('arjun','withdraw',key,403);
  await request('arjun','approve',key,400);
  await request('arjun','reject',key,400);
  const statuses=await Promise.all(['approve','reject'].map(action=>
    request('arjun',action,{...key,note:'Dev covers handover.'},0)));
  assert.deepEqual(statuses.sort(),[200,409]);
  await close();await boot();
  const after=await request('maya');
  const history=after.events.filter(e=>e.requestID===own.ID);
  assert.equal(history.length,2);assert.equal(history[1].actor,'arjun');
  assert.equal(history[1].note,'Dev covers handover.');
  await request('maya','withdraw',key,409);
  await request('arjun','reset');
  assert.equal((await request('arjun')).requests.length,6);
  const future=new Date(Date.UTC(new Date().getUTCFullYear()+2,1,1));
  while(future.getUTCDay()%6===0)future.setUTCDate(future.getUTCDate()+1);
  const day=future.toISOString().slice(0,10);
  const saved=await request('maya','submit',{kind:'Personal',startsOn:day,endsOn:day,owner:'arjun',status:'Approved'});
  assert.equal(saved.owner,'maya');assert.equal(saved.status,'Pending');
  const ref={ID:saved.ID,revision:1};
  const update={...ref,startsOn:day,endsOn:day,kind:'Annual',reason:'Family event'};
  await request('arjun','revise',update,403);
  await request('maya','comment',{...ref,note:'  '},400);
  const revised=await request('maya','revise',update);
  assert.equal(revised.revision,2);
  assert.equal(revised.kind,'Annual');
  await request('arjun','approve',ref,409);
  const comment=await request('arjun','comment',{...ref,revision:2,note:'Please confirm coverage.'});
  assert.equal(comment.status,'Pending');
  await close();await boot();
  const persisted=await request('maya');
  const log=persisted.events.filter(e=>e.requestID===saved.ID);
  assert.deepEqual(log.map(e=>e.operation),['submit','revise','comment']);
  assert.equal(log[2].note,'Please confirm coverage.');
  await request('maya','withdraw',{...ref,revision:3});
  await request('arjun','comment',{...ref,revision:4,note:'Too late'},409);
});