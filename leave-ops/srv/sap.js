const cds=require('@sap/cds');
const {verify}=require('../lib/sap-checks');
const {simulatedRead}=require('../lib/sap-fixtures');
async function readDestination(destinationName,url) {
  const {executeHttpRequest}=require('@sap-cloud-sdk/http-client');
  const response=await executeHttpRequest({destinationName},{
    method:'GET',url,headers:{Accept:'application/json'},timeout:6000,maxRedirects:0
  });
  return response.data;
}
module.exports=async function verifyApproval(row,personnel) {
  const demo=cds.env.profiles.includes('development') &&
    !cds.env.profiles.includes('production') && !process.env.VCAP_APPLICATION &&
    process.env.LEAVE_SIMULATE==='1';
  const result=await verify(row,personnel,demo?simulatedRead(personnel):readDestination);
  return (demo?'Simulation · ':'')+result;
};