// Runs an isolated CAP development instance. Never bind this check to production.
const assert=require('node:assert/strict');
async function run(){
  if(process.env.VCAP_APPLICATION||process.env.VCAP_SERVICES||process.env.NODE_ENV==='production')
    throw Error('Use an unbound development workspace.');
  process.env.NODE_ENV='development';
  process.env.LEAVE_SIMULATE='1';
  const cds=require('@sap/cds');
  const db=cds.env.requires.db;
  if(db?.kind!=='sqlite'||(db.credentials?.url && db.credentials.url!==':memory:')||db.credentials?.database)
    throw Error('Verification requires in-memory SQLite.');
  if(cds.env.requires.auth.kind!=='mocked')throw Error('Mock development authentication required.');
  const model=await cds.load('*');
  const xml=cds.compile.to.edmx(model,{service:'LeaveService'});
  for(const text of ['Requests','Events','approve','reject','LineItem','SelectionFields'])assert.ok(xml.includes(text),text);
  const server=await cds.server({port:0,host:'127.0.0.1',in_memory:true});
  try{
    const root='http://127.0.0.1:'+server.address().port+'/odata/v4/leave/';
    await require('./cap-smoke')(root);
  }finally{
    server.closeAllConnections?.();
    await new Promise(resolve=>server.close(resolve));
    await cds.shutdown();
  }
}
run().catch(error=>{console.error(error.message);process.exitCode=1});