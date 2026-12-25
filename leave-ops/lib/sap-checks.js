'use strict';
const {Problem,check,daysBetween}=require('./policy');

function key(value,max) {
  check(typeof value==='string' && value.length<=max && /^[A-Za-z0-9_-]+$/.test(value),
    'Unexpected assignment identifier.',502);
  return value;
}
function collection(name,fields,filter) {
  return '/'+name+'?$select='+fields+'&$filter='+encodeURIComponent(filter)+'&$top=2';
}
function validateInput(row,personnel) {
  daysBetween(row.startsOn,row.endsOn);
  check(typeof personnel==='string' && /^\d{8}$/.test(personnel),
    'Employee needs an eight-digit ERP personnel number.',409);
}
function assignmentPath(row,personnel) {
  validateInput(row,personnel);
  return collection('ZLO_Assignment','PersonnelNumber,ControllingArea,CostCenter',
    "PersonnelNumber eq '"+personnel+"' and ValidFrom le datetime'"+row.startsOn+
    "T00:00:00' and ValidTo ge datetime'"+row.endsOn+"T00:00:00'");
}
function centerPath(row,assignment) {
  const area=key(assignment.ControllingArea,4), center=key(assignment.CostCenter,10);
  return collection('A_CostCenter','ControllingArea,CostCenter',
    "ControllingArea eq '"+area+"' and CostCenter eq '"+center+
    "' and ValidityStartDate le datetime'"+row.startsOn+"T00:00:00' and ValidityEndDate ge datetime'"+row.endsOn+"T00:00:00'");
}
function overlapPath(row,personnel) {
  validateInput(row,personnel);
  return collection('ApprovedAbsences','LeaveId',
    "EmployeeId eq '"+personnel+"' and StartDate le "+row.endsOn+" and EndDate ge "+row.startsOn);
}
function one(response,message) {
  const rows=response?.d?.results;
  check(Array.isArray(rows),'Invalid OData V2 response.',502);
  check(rows.length===1 && !response.d.__next && rows[0],message,409);
  return rows[0];
}
async function verify(row,personnel,get) {
  async function read(destination,path) {
    try {return await get(destination,path)}
    catch {throw new Problem(503,destination+' unavailable. Approval was not saved.')}
  }
  const assignment=one(await read('LEAVE_ERP',assignmentPath(row,personnel)),
    'Expected one ERP assignment covering the full absence.');
  check(assignment.PersonnelNumber===personnel,'ERP employee mismatch.',502);
  const center=one(await read('LEAVE_S4',centerPath(row,assignment)),
    'Cost center is not valid for the full absence.');
  check(center.ControllingArea===assignment.ControllingArea && center.CostCenter===assignment.CostCenter,
    'S/4HANA returned a different cost center.',502);
  const result=await read('LEAVE_RAP',overlapPath(row,personnel));
  check(Array.isArray(result?.value) && !result['@odata.nextLink'],'Incomplete RAP response.',502);
  check(!result.value.length,'RAP already has an approved absence in this period.',409);
  return 'ERP assignment valid · S/4HANA center valid · RAP clear';
}
module.exports={verify};