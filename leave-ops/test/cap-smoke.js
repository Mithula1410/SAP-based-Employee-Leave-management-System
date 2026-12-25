// Run only against a disposable local CAP development database.
const assert=require('node:assert/strict');
module.exports=async function run(root){
async function call(user,path,data,expected=200) {
  const response=await fetch(root+path,{
    redirect:'error',
    method:data?'POST':'GET',
    headers:{Authorization:'Basic '+Buffer.from(user+':demo').toString('base64'),
      'Content-Type':'application/json','Accept':'application/json'},
    body:data?JSON.stringify(data):undefined
  });
  const json=await response.json();
  assert.equal(response.status,expected,JSON.stringify(json.error));
  return json;
}
  const metadata=await fetch(root+'$metadata',{headers:{Authorization:'Basic '+Buffer.from('maya:demo').toString('base64')}});
  assert.equal(metadata.status,200);
  assert.match(await metadata.text(),/ActionImport Name="approve"/);
  const profile=await call('maya','profile()');
  assert.equal(profile.ID,'maya');
  const day=new Date(Date.UTC(new Date().getUTCFullYear()+1,1,1));
  while(day.getUTCDay()%6===0)day.setUTCDate(day.getUTCDate()+1);
  const date=day.toISOString().slice(0,10);
  const row=await call('maya','submit',{startsOn:date,endsOn:date,reason:'CAP smoke test',kind:'Annual'});
  assert.equal(row.status,'Pending');
  const decision={ID:row.ID,revision:row.revision,note:'Test handover'};
  await call('maya','approve',decision,403);
  const reviewed=await call('arjun','approve',decision);
  assert.equal(reviewed.status,'Approved');
  assert.match(reviewed.verification,/RAP clear/);
  await call('arjun','reject',decision,409);
  const log=await call('maya','Events?$filter=requestID%20eq%20'+row.ID);
  assert.equal(log.value.length,2);
  console.log('CAP smoke test passed');
}
if(require.main===module)module.exports('http://localhost:4004/odata/v4/leave/').catch(error=>{console.error(error);process.exitCode=1});