'use strict';
// Development-only subset used by the SAPUI5 review worklist.
const {visible,check}=require('../lib/policy');
const root='/odata/v4/leave/';
const properties={ID:'Guid',team:'String',owner:'String',employee:'String',reviewer:'String',
  kind:'String',startsOn:'Date',endsOn:'Date',units:'Int32',reason:'String',status:'String',
  verification:'String',revision:'Int32'};
const actions=['approve','reject'];
const metadata=`<?xml version="1.0" encoding="utf-8"?>
<edmx:Edmx Version="4.0" xmlns:edmx="http://docs.oasis-open.org/odata/ns/edmx">
<edmx:DataServices><Schema Namespace="LeaveService" xmlns="http://docs.oasis-open.org/odata/ns/edm">
<EntityType Name="Requests"><Key><PropertyRef Name="ID"/></Key>
${Object.entries(properties).map(([k,type])=>'<Property Name="'+k+'" Type="Edm.'+type+'"'+(k==='ID'?' Nullable="false"':'')+'/>').join('\n')}
</EntityType>
${actions.map(action=>`<Action Name="${action}"><Parameter Name="ID" Type="Edm.Guid"/>
<Parameter Name="revision" Type="Edm.Int32"/><Parameter Name="note" Type="Edm.String"/>
<ReturnType Type="LeaveService.Requests"/></Action>`).join('\n')}
<EntityContainer Name="EntityContainer">
<EntitySet Name="Requests" EntityType="LeaveService.Requests"/>
${actions.map(action=>`<ActionImport Name="${action}" Action="LeaveService.${action}"/>`).join('\n')}
</EntityContainer></Schema></edmx:DataServices></edmx:Edmx>`;
function readPage(url,actor,rows) {
  const page=url.searchParams;
  for(const key of page.keys())check(['$skip','$top','$count'].includes(key),'Unsupported query option.');
  const skip=Number(page.get('$skip')??0),top=Number(page.get('$top')??Number.MAX_SAFE_INTEGER);
  check(Number.isSafeInteger(skip)&&skip>=0&&Number.isSafeInteger(top)&&top>=0,'Invalid paging.');
  const allowed=rows.filter(r=>visible(actor,r));
  const value=allowed.slice(skip,skip+Math.min(top,100));
  const result={'@odata.context':'$metadata#Requests',value};
  if(page.get('$count')==='true')result['@odata.count']=allowed.length;
  if(value.length<top && skip+value.length<allowed.length) {
    const next=skip+value.length;
    result['@odata.nextLink']='Requests?$skip='+next+(page.has('$top')?'&$top='+(top-value.length):'');
  }
  return result;
}
module.exports={root,metadata,actions,readPage};