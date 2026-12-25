const {test}=require('node:test');
const assert=require('node:assert/strict');
const {verify}=require('../lib/sap-checks');
const {simulatedRead}=require('../lib/sap-fixtures');
const row={startsOn:'2030-01-04',endsOn:'2030-01-07'};
const id='00001001',fixture=simulatedRead(id);
test('ERP, S/4HANA and RAP filters cover full interval and use server-side employee mapping',async()=>{
  const calls=[];
  const result=await verify(row,id,(name,path)=>{
    calls.push(name);
    const url=new URL(path,'https://example.invalid');
    const filter=url.searchParams.get('$filter');
    assert.match(filter,/2030-01-04/);
    assert.match(filter,/2030-01-07/);
    if(name==='LEAVE_S4') assert.match(filter,/CostCenter eq '0000004711'/);
    else assert.match(filter,/00001001/);
    assert.doesNotMatch(path,/Reason|EmployeeName/);
    return fixture(name);
  });
  assert.deepEqual(calls,['LEAVE_ERP','LEAVE_S4','LEAVE_RAP']);
  assert.match(result,/RAP clear/);
});
for(const [label,destination,payload,status] of [
  ['no assignment','LEAVE_ERP',{d:{results:[]}},409],
  ['employee mismatch','LEAVE_ERP',{d:{results:[{PersonnelNumber:'99999999'}]}},502],
  ['unexpected key','LEAVE_ERP',{d:{results:[{PersonnelNumber:id,ControllingArea:'1000',CostCenter:"X'"}]}},502],
  ['expired center','LEAVE_S4',{d:{results:[]}},409],
  ['wrong center','LEAVE_S4',{d:{results:[{CostCenter:'X'}]}},502],
  ['truncated response','LEAVE_RAP',{value:[],'@odata.nextLink':'page2'},502],
  ['duplicate absence','LEAVE_RAP',{value:[{LeaveId:'1'}]},409],
  ['unexpected format','LEAVE_RAP',{d:{results:[]}},502],
  ['network failure','LEAVE_RAP',null,503]
]) test(label,async()=>{
  await assert.rejects(verify(row,id,name=>{
    if(name!==destination)return fixture(name);
    if(!payload)throw Error('private transport details');
    return payload;
  }),e=>e.status===status&&!e.message.includes('private'));
});
test('invalid employee mapping never calls a destination',async()=>{
  let calls=0;
  await assert.rejects(verify(row,"'bad",()=>calls++),{status:409});
  assert.equal(calls,0);
});