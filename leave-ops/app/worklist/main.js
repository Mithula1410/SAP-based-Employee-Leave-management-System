sap.ui.define([
  'sap/m/App','sap/m/Page','sap/m/Table','sap/m/Column','sap/m/ColumnListItem',
  'sap/m/Text','sap/m/Button','sap/m/Toolbar','sap/m/ToolbarSpacer','sap/m/Title',
  'sap/m/ObjectStatus','sap/m/Dialog','sap/m/TextArea','sap/m/MessageBox',
  'sap/m/MessageToast','sap/m/MessageStrip','sap/m/SearchField','sap/ui/model/json/JSONModel',
  'sap/m/VBox','sap/m/Label'
],function(App,Page,Table,Column,Row,Text,Button,Toolbar,Spacer,Title,Status,Dialog,TextArea,
  MessageBox,Toast,Strip,Search,JSONModel,VBox,Label){
  'use strict';
  const local=!!document.querySelector('meta[name="local-demo"]');
  const root='/odata/v4/leave/';
  const model=new JSONModel({rows:[],title:'Leave requests'});
  let requests=[],query='';
  async function request(path,data){
    const headers={Accept:'application/json'};
    if(local)headers['x-demo-user']='arjun';
    if(data){
      headers['Content-Type']='application/json';
      if(!local){
        const res=await fetch(root,{headers:{'x-csrf-token':'Fetch'}});
        const token=res.headers.get('x-csrf-token');
        if(token)headers['x-csrf-token']=token;
      }
    }
    const res=await fetch(root+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined});
    const json=await res.json().catch(()=>null);
    if(!res.ok||!json)throw Error(json?.error?.message||'Check your SAP session and refresh.');
    return json;
  }
  function filter(){
    const rows=requests.filter(r=>(r.employee+' '+r.kind+' '+r.status).toLowerCase().includes(query));
    model.setSizeLimit(Math.max(100,rows.length));
    model.setData({rows,title:'Leave requests ('+rows.length+')'});
  }
  async function refresh(){
    table.setBusy(true);
    try{
      const actor=local?{ID:'arjun',manager:true}:await request('profile()');
      let next='Requests',rows=[];
      while(next){
        const page=await request(next);
        for(const row of page.value)rows.push({...row,canReview:!!actor.manager&&row.reviewer===actor.ID&&
          row.owner!==actor.ID&&row.status==='Pending'});
        next=page['@odata.nextLink'];
        if(next){
          const link=new URL(next,location.origin+root);
          if(link.origin!==location.origin||link.pathname!==root+'Requests')throw Error('Unexpected next page.');
          next='Requests'+link.search;
        }
      }
      requests=rows.sort((a,b)=>Number(b.canReview)-Number(a.canReview)||a.startsOn.localeCompare(b.startsOn));
      filter();
    }catch(e){requests=[];filter();MessageBox.error(e.message)}
    finally{table.setBusy(false)}
  }
  function review(record){
    const note=new TextArea({width:'100%',rows:4,maxLength:240,placeholder:'Required for rejection or overlapping team leave'});
    const dialog=new Dialog({title:'Review leave',contentWidth:'28rem',
      content:new VBox({items:[
        new Text().setText(record.employee+' · '+record.kind+' · '+record.units+' working days'),
        new Text({text:record.startsOn+' – '+record.endsOn}),
        new Text().setText(record.reason||'No reason supplied').addStyleClass('sapUiSmallMarginBottom'),
        new Label({text:'Decision note or coverage plan',labelFor:note}),note
      ]}).addStyleClass('sapUiMediumMargin'),
      buttons:[new Button({text:'Approve',type:'Accept',press:()=>decide('approve')}),
        new Button({text:'Reject',type:'Reject',press:()=>decide('reject')}),
        new Button({text:'Cancel',press:()=>dialog.close()})],
      afterClose:()=>dialog.destroy()});
    let saving=false;
    async function decide(action){
      if(saving)return;
      saving=true;dialog.setBusy(true);
      try{
        const saved=await request(action,{ID:record.ID,revision:record.revision,note:note.getValue()});
        dialog.close();Toast.show(saved.status);await refresh();
      }catch(e){dialog.setBusy(false);saving=false;MessageBox.error(e.message)}
    }
    dialog.open();
  }
  const table=new Table({growing:true,growingThreshold:30,sticky:['ColumnHeaders','HeaderToolbar'],
    headerToolbar:new Toolbar({content:[new Title({text:'{/title}'}),new Spacer(),
      new Search({width:'40%',liveChange:e=>{query=e.getParameter('newValue').toLowerCase().trim();filter()}}),
      new Button({icon:'sap-icon://refresh',tooltip:'Refresh',press:refresh})]}),
    columns:['Employee','Type','From','Through','Days','Status','Decision'].map((label,i)=>
      new Column({header:new Text({text:label}),demandPopin:i>0,minScreenWidth:i>0?'Tablet':'Phone'})),
    items:{path:'/rows',templateShareable:false,template:new Row({cells:[
      ...['employee','kind','startsOn','endsOn','units'].map(k=>new Text({text:'{'+k+'}'})),
      new Status({text:'{status}',state:{path:'status',formatter:s=>({Approved:'Success',Pending:'Warning',Rejected:'Error'})[s]||'None'}}),
      new Button({text:'Review',visible:'{canReview}',press:e=>review(e.getSource().getBindingContext().getObject())})
    ]})}});
  table.setModel(model);
  const page=new Page({title:'Orbit · Leave operations',showNavButton:true,navButtonPress:()=>location.assign('/index.html'),
    content:[new Strip({showIcon:true,text:local?'Local manager demo · SAP system responses are simulated.':'SAP CAP · Access follows your signed-in profile.'}),table]});
  document.getElementById('startup').remove();
  new App({pages:[page],height:'100vh'}).placeAt('content');refresh();
});