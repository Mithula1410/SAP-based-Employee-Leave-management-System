// Self-contained presentation fallback for machines without Node. No live data.
const fs=require('node:fs');
const {actors,seed}=require('./fixtures');
const read=file=>fs.readFileSync(file,'utf8');
const html=read('app/index.html')
  .replace('<head>','<head><meta name="local-demo">')
  .replace('<link rel="stylesheet" href="style.css">','<style>'+read('app/style.css')+'</style>');
const policy=read('lib/policy.js')
  .replace("const { randomUUID } = require('node:crypto');","const randomUUID = () => crypto.randomUUID();")
  .split('module.exports')[0];
const sap=read('lib/sap-checks.js').split('module.exports')[0].replace("const {Problem,check,daysBetween}=require('./policy');",'')
  +read('lib/sap-fixtures.js').split('module.exports')[0];
const client=read('app/main.js').replace('Local SQLite demo','Offline snapshot · Changes clear on reload');
const adapter=`
const actors=${JSON.stringify(actors)};
${seed.toString()}
let rows=[], history=[];
function save(actor,action,data,receipt) {
  const {row,event}=change(actor,rows,action,data);
  if(receipt)row.verification=event.verification=receipt;
  rows=rows.filter(r=>r.ID!==row.ID).concat(row); history.push(event);return row;
}
function reset(){rows=[];history=[];seed(save)}
reset();
const fetch=async(path,options={})=>{
  const actor=actors.find(a=>a.ID===options.headers['x-demo-user']);
  const result=value=>({ok:true,json:async()=>value});
  if(path==='/demo')return result({users:actors.slice(0,2)});
  if(path==='/api')return result({profile:actor,requests:rows.filter(r=>visible(actor,r)),events:history.filter(e=>visible(actor,e))});
  if(path==='/api/reset'){reset();return result({})}
  const action=path.split('/').pop(),input=JSON.parse(options.body);
  let receipt;
  if(action==='approve') {
    const {row}=change(actor,rows,action,input);
    receipt='Simulation · '+await verify(row,'00001001',simulatedRead('00001001'));
  }
  return result(save(actor,action,input,receipt));
};
`;
const script='(function(){'+policy+sap+adapter+'(function(fetch){'+client+'})(fetch);})();';
new Function(script);
fs.writeFileSync('Preview.html',html.replace('<script defer src="main.js"></script>','')
  .replace('</body>',()=>'<script>'+script+'</script></body>'));