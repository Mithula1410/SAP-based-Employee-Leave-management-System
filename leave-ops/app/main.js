'use strict';
const $ = id => document.getElementById(id);
const form = $('form'), fields = form.elements;
let demo = false, profile, requests = [], events = [], selected, monday, loading = false;
const base = '/odata/v4/leave/';
const iso = d => d.toISOString().slice(0,10);
const shift = (day,n) => iso(new Date(Date.parse(day)+86400000*n));
const date = day => new Date(day).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
const range = r => date(r.startsOn)+' – '+date(r.endsOn)+' '+r.endsOn.slice(0,4);
const active = r => ['Pending','Approved'].includes(r.status);
function node(parent,tag,text,cls='') {
  const el=document.createElement(tag);
  el.textContent=text;el.className=cls;parent.append(el);
  return el;
}
const icons={
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 inbox:'M3 13l3-9h12l3 9v7H3z M3 13h5l2 3h4l2-3h5',
 calendar:'M4 5h16v16H4z M8 3v4m8-4v4M4 10h16M8 14h2m4 0h2M8 17h2',
 activity:'M2 12h5l3-8 4 16 3-8h5',
 refresh:'M20 10a8 8 0 1 0-1 7 M20 4v6h-6',
 layers:'M12 3l10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5',
 bell:'M4 17h16l-2-3V9a6 6 0 0 0-12 0v5z M10 20q2 3 4 0',
 download:'M12 3v12l-5-5m5 5 5-5M4 15v5h16v-5',
 plus:'M5 12h14M12 5v14',check:'M4 12l5 5L20 6',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
 alert:'M10.4 4a1.8 1.8 0 0 1 3.2 0L22 19q0 2-2 2H4q-2 0-2-2z M12 10v4m0 3v.1',
 done:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6'
};
function svgElement(parent,tag,attrs){
  const item=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,val] of Object.entries(attrs))item.setAttribute(key,val);
  parent.append(item);return item;
}
function icon(el,id){
  el.dataset.icon=id;
  const svg=svgElement(el,'svg',{viewBox:'0 0 24 24','aria-hidden':'true'});
  svgElement(svg,'path',{d:icons[id]});
}
document.querySelectorAll('[data-icon]').forEach(el=>icon(el,el.dataset.icon));
let page='Overview',editing=false,noticeTimer;
function notify(text){
  clearTimeout(noticeTimer);
  $('notice').textContent=text;
  if(text)noticeTimer=setTimeout(()=>$('notice').textContent='',4500);
}
function initials(name){return name.split(' ').map(s=>s[0]).join('').slice(0,2)}
function person(parent,name){
  const box=node(parent,'div','','person');
  node(box,'span',initials(name),'avatar');node(box,'span',name);
}
const eventName=e=>e.operation==='comment'?'Message':e.operation==='revise'?'Edited':e.state==='Pending'?'Submitted':e.state;
function timeline(){
  const feed=$('feed');feed.replaceChildren();
  const filter=$('eventFilter').value;
  const byID=new Map(requests.map(r=>[r.ID,r]));
  const latest=[...events].reverse().sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt));
  for(const e of latest){
    const r=byID.get(e.requestID);
    if(!r || (filter==='Messages'&&e.operation!=='comment') ||
      (filter==='Decisions'&&!['Rejected','Approved'].includes(e.state)) ||
      (filter==='Edits'&&e.operation!=='revise'))continue;
    const button=node(feed,'button','','event');button.onclick=()=>openRequest(r);
    node(button,'span',initials(r.employee),'avatar');
    const text=node(button,'div',r.employee+' · '+eventName(e)+' by '+e.actor);
    node(text,'small',e.note||r.kind+' leave');
    node(button,'time',new Date(e.occurredAt).toLocaleString());
  }
  if(!feed.children.length)node(feed,'p','No activity for this filter.');
}
function navigate(target){
  if(!profile || loading)return;
  page=target;render();
  $('content').classList.remove('animate');
  void $('content').offsetWidth;
  $('content').classList.add('animate');
}
function showStatus(status){
  $('filter').value=status;$('search').value='';navigate('Requests');
}
function layout(){
  const home=page==='Overview', schedule=page==='Calendar';
  document.querySelectorAll('[data-page]').forEach(b=>{
    if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  });
  $('crumb').textContent=page;
  $('title').textContent=home?(profile.manager?'Team overview':'My leave'):page;
  $('summary').textContent=home?(profile.manager?'Review leave requests and plan coverage for your team.':'Check your balance and plan time away.'):
    {Requests:'Search, sort and review leave requests.',Calendar:'Select a leave period to open the request.',Activity:'Decisions, messages and edits for your requests.'}[page];
  $('cards').hidden=!home;$('visuals').hidden=!home&&!schedule;
  $('visuals').classList.toggle('single',schedule);
  $('distribution').hidden=!home;
  $('schedule').hidden=false;
  $('calendarTitle').textContent=profile.manager?'Team calendar':'My calendar';
  $('register').hidden=!home && page!=='Requests';
  $('history').hidden=page!=='Activity';
  $('yearLabel').hidden=profile.manager||!home;
  $('export').hidden=$('register').hidden;
  $('review').hidden=!profile.manager;
  const pending=requests.filter(r=>r.status==='Pending'&&r.reviewer===profile.ID);
  $('review').disabled=!pending.length;
  $('review').onclick=()=>{if(pending[0])openRequest(pending[0])};
  $('badge').textContent=requests.filter(r=>r.status==='Pending').length;
  $('filter').lastElementChild.hidden=!profile.manager;
}
function breakdown(){
  const parent=$('breakdown');parent.replaceChildren();
  const ring=node(parent,'div','','ring');
  const svg=svgElement(ring,'svg',{viewBox:'0 0 120 120','aria-hidden':'true'});
  const attrs={cx:60,cy:60,r:50,fill:'none','stroke-width':14,pathLength:100};
  svgElement(svg,'circle',{...attrs,stroke:'#f0f2f7'});
  const center=node(ring,'div','');node(center,'b',requests.length);node(center,'span','Requests');
  let offset=0;
  const key=node(parent,'div','', 'key');
  for(const [state,color] of Object.entries({Pending:'#f6b349',Approved:'#18ac91',Rejected:'#ec7488',Withdrawn:'#b4bfd3'})){
    const total=requests.filter(r=>r.status===state).length;
    const share=100*total/(requests.length||1);
    if(total)svgElement(svg,'circle',{...attrs,stroke:color,'stroke-dasharray':(share===100?100:share-Math.min(.8,share*.1))+' 100','stroke-dashoffset':-offset});
    offset+=share;
    const b=node(key,'button','');node(b,'i','',state);node(b,'span',state);node(b,'b',total);
    b.onclick=()=>showStatus(state);
  }
}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>navigate(b.dataset.page));
$('updates').onclick=()=>{$('eventFilter').selectedIndex=0;navigate('Activity')};
$('eventFilter').onchange=timeline;
$('today').onclick=()=>{const day=iso(new Date());monday=shift(day,-((new Date(day).getUTCDay()+6)%7));calendar()};
$('sort').onchange=list;

function weekdays(start,end) {
  const days=[];
  if(!start || !end || end<start || start.slice(0,4)!==end.slice(0,4)) return days;
  for(let d=start;d<=end;d=shift(d,1)) if(new Date(d).getUTCDay()%6) days.push(d);
  return days;
}
function conflict(r) {
  return r.status==='Pending' && weekdays(r.startsOn,r.endsOn).some(day =>
    requests.some(other=>other.team===r.team && other.status==='Approved' &&
      other.startsOn<=day && other.endsOn>=day));
}
async function api(path,body) {
  const headers={Accept:'application/json'};
  if(demo) headers['x-demo-user']=$('user').value;
  if(body) {
    headers['Content-Type']='application/json';
    if(!demo) {
      const token=await fetch(base,{headers:{'x-csrf-token':'Fetch'}});
      const value=token.headers.get('x-csrf-token');
      if(value) headers['x-csrf-token']=value;
    }
  }
  const response=await fetch(path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined});
  const data=await response.json().catch(()=>null);
  if(!response.ok || !data) throw Error(data?.error?.message || data?.error || 'Could not load the service. Check your sign-in.');
  return data;
}
async function collection(name) {
  let url=base+name, result=[];
  while(url) {
    const page=await api(url);
    result.push(...page.value);
    const next=page['@odata.nextLink'];
    url=next?new URL(next,new URL(url,location.origin)).href:null;
    if(url && new URL(url).origin!==location.origin) throw Error('Invalid page link.');
  }
  return result;
}
async function load(message='',focusDate) {
  if(loading) return;
  loading=true;
  $('user').disabled=true;
  clearTimeout(noticeTimer);
  $('notice').textContent='Loading requests…';
  try {
    if(demo) ({profile,requests,events}=await api('/api'));
    else [profile,requests,events]=await Promise.all([api(base+'profile()'),collection('Requests'),collection('Events')]);
    requests.sort((a,b)=>Number(b.status==='Pending')-Number(a.status==='Pending')||a.startsOn.localeCompare(b.startsOn));
    const first=focusDate||requests.find(r=>r.status==='Pending')?.startsOn||iso(new Date());
    monday=shift(first,-((new Date(first).getUTCDay()+6)%7));
    $('avatar').textContent=initials(profile.displayName);
    $('sapLink').hidden=location.protocol==='file:'||(demo&&!profile.manager);
    $('account').textContent=demo?'':profile.displayName;
    $('context').textContent=profile.team+' · '+(profile.manager?'Manager':'Employee');

    $('new').hidden=profile.manager;
    $('content').hidden=false;
    notify(message);
    $('yearLabel').hidden=profile.manager;
    const current=iso(new Date()).slice(0,4);
    const years=new Set([current,String(Number(current)+1),...requests.map(r=>r.startsOn.slice(0,4))]);
    const chosen=focusDate?.slice(0,4)||$('year').value||
      requests.find(r=>active(r)&&r.endsOn>=iso(new Date()))?.startsOn.slice(0,4)||current;
    $('year').replaceChildren();
    for(const y of [...years].sort())node($('year'),'option',y).value=y;
    $('year').value=years.has(chosen)?chosen:current;
    render();
  } catch(e) {
    requests=[];events=[];profile=null;
    for(const id of ['cards','rows','calendar','avatar','summary']) $(id).replaceChildren();
    $('content').hidden=true;
    $('account').textContent=$('context').textContent='';
    $('review').hidden=true;
    $('title').textContent='Leave Operations';
    $('yearLabel').hidden=true;
    $('export').hidden=true;
    $('new').hidden=true;
    $('notice').textContent=e.message;
  } finally {loading=false;$('user').disabled=false}
}
function balance(year) {
  const sum=status=>requests.filter(r=>r.owner===profile.ID&&r.startsOn.startsWith(year)&&r.status===status)
    .reduce((n,r)=>n+r.units,0);
  const used=sum('Approved'), held=sum('Pending');
  return {used,held,free:profile.allowance-used-held};
}
function render() {
  if(!profile) return;
  const year=$('year').value;
  const {used,held,free}=balance(year);
  const count=state=>requests.filter(r=>r.status===state).length;
  const cards=profile.manager?
    [['Awaiting review',count('Pending')],['Coverage conflicts',requests.filter(conflict).length],
     ['Approved requests',count('Approved')],['Total requests',requests.length]]:
    [['Available · '+year,free],['Reserved days',held],['Approved days',used],['Yearly allowance',profile.allowance]];
  $('cards').replaceChildren();
  layout();
  cards.forEach(([title,n],index)=>{
    const card=node($('cards'),'article','');
    node(card,'span',title,'label');
    node(card,'b',n);
    icon(node(card,'span',''),(profile.manager?['clock','alert','done','layers']:['calendar','clock','done','layers'])[index]);
    if(profile.manager){
      card.setAttribute('role','button');card.tabIndex=0;
      card.onclick=()=>showStatus(['Pending','Coverage conflicts','Approved','All statuses'][index]);
      card.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();card.click()}};
    }
  });
  calendar(); list();breakdown();timeline();
}
function calendar() {
  const table=$('calendar');table.replaceChildren();
  if(!profile)return;
  const days=Array.from({length:5},(_,i)=>shift(monday,i));
  $('week').textContent=date(monday)+' – '+date(days[4])+' '+days[4].slice(0,4);
  const head=node(node(table,'thead',''),'tr','');node(head,'th','Employee');
  days.forEach((d,i)=>node(head,'th',['Mon','Tue','Wed','Thu','Fri'][i]+' '+d.slice(-2)));
  const body=node(table,'tbody','');
  const people=new Map(requests.filter(r=>active(r)&&r.startsOn<=days[4]&&r.endsOn>=monday).map(r=>[r.owner,r.employee]));
  if(!people.size)node(node(body,'tr',''),'td','No planned absences this week.').colSpan=6;
  for(const [owner,name] of people) {
    const row=node(body,'tr','');person(node(row,'td',''),name);
    for(let i=0;i<days.length;i++) {
      const day=days[i];
      const leave=requests.find(r=>r.owner===owner&&active(r)&&r.startsOn<=day&&day<=r.endsOn);
      const cell=node(row,'td',leave?'':'·');
      if(!leave)continue;
      let span=1;
      while(i+span<days.length&&days[i+span]<=leave.endsOn)span++;
      cell.colSpan=span;i+=span-1;
      const b=node(cell,'button',span>1?leave.kind+' · '+leave.status:leave.kind,leave.status);
      b.title=name+' · '+leave.status+' · '+range(leave);
      b.setAttribute('aria-label',b.title);
      b.onclick=()=>openRequest(leave);
    }
  }
}
function filtered() {
  const q=$('search').value.toLowerCase().trim();
  const result=requests.filter(r=>(!$('filter').selectedIndex || r.status===$('filter').value ||
    ($('filter').value==='Coverage conflicts'&&conflict(r))) && (r.employee+' '+r.kind).toLowerCase().includes(q));
  const sort=$('sort').value;
  if(sort==='Start date') result.sort((a,b)=>a.startsOn.localeCompare(b.startsOn));
  if(sort==='Most days') result.sort((a,b)=>b.units-a.units);
  if(sort==='Employee') result.sort((a,b)=>a.employee.localeCompare(b.employee));
  return result;
}
function list() {
  const matches=filtered(), body=$('rows');body.replaceChildren();
  $('listTitle').textContent='Requests ('+matches.length+')';
  if(!matches.length) node(node(body,'tr',''),'td','No matching requests.').colSpan=6;
  for(const r of matches) {
    const tr=node(body,'tr','');
    person(node(tr,'td',''),r.employee);
    for(const value of [r.kind,range(r),r.units])node(tr,'td',value);
    const cell=node(tr,'td','');
    node(cell,'em',r.status,r.status);
    if(profile.manager && conflict(r)){
      const flag=node(cell,'span','','flag');icon(flag,'alert');
      flag.title='Coverage conflict';flag.setAttribute('aria-label','Coverage conflict');
    }
    const review=profile.manager&&r.status==='Pending';
    node(node(tr,'td',''),'button',review?'Review':'View',review?'review':'').onclick=()=>openRequest(r);
  }
}
function openRequest(r,edit=false) {
  if(loading || !profile)return;
  selected=r;editing=edit;delete form.dataset.action;
  form.reset();$('error').textContent='';$('estimate').textContent='';
  $('fields').hidden=!!r&&!editing;
  for(const field of $('fields').querySelectorAll('input,select,textarea'))field.disabled=$('fields').hidden;
  $('dialogTitle').textContent=r?r.employee+' · '+r.status:'Request leave';
  const details=$('details');details.replaceChildren();$('actions').replaceChildren();
  const button=(label,action,cls='primary')=>{const b=node($('actions'),'button',label,cls);b.value=action;b.type='submit';b.onclick=()=>{form.dataset.action=action}};
  $('noteLabel').hidden=true;
  if(!r || editing) {
    fields.startsOn.min=fields.endsOn.min=iso(new Date());
    if(editing){
      $('dialogTitle').textContent='Edit request';
      for(const field of ['kind','startsOn','endsOn','reason'])fields[field].value=r[field];
      $('fields').oninput();
      const cancel=node($('actions'),'button','Cancel');cancel.type='button';cancel.onclick=()=>openRequest(r);
    }
    button(editing?'Save changes':'Submit request',editing?'revise':'submit');
  } else {
    node(details,'p',r.kind+' · '+range(r)+' · '+r.units+' workday(s)');
    node(details,'p',r.reason||'No reason supplied.');
    if(profile.manager && conflict(r)){
      const away=requests.filter(other=>other.status==='Approved' && other.team===r.team &&
        weekdays(r.startsOn,r.endsOn).some(day=>day>=other.startsOn&&day<=other.endsOn));
      node(details,'p',away.map(a=>a.employee+' ('+range(a)+')').join(', ')+
        ' · Add a coverage plan before approving.','warning');
    }
    node(details,'h3','Activity');
    for(const event of events.filter(e=>e.requestID===r.ID).sort((a,b)=>a.revision-b.revision)) {
      const entry=node(details,'section','');
      node(entry,'b',eventName(event)+' · '+event.actor);
      node(entry,'p',new Date(event.occurredAt).toLocaleString());
      if(event.note)node(entry,'p',event.note);
      if(event.verification)node(entry,'p',event.verification,'Approved');
    }
    if(r.status==='Pending'){
      $('noteLabel').hidden=false;
      const owner=r.owner===profile.ID;
      $('noteTitle').textContent=owner?'Message to reviewer':'Message or decision note';
      fields.note.placeholder=owner?'Add context for your reviewer':'A note is required for rejection or a coverage conflict';
      if(owner){
        button('Withdraw','withdraw','Rejected');
        const editButton=node($('actions'),'button','Edit request');
        editButton.type='button';editButton.onclick=()=>openRequest(r,true);
      }
      button('Send message','comment',owner?'primary':'');
    }
    if(r.status==='Pending' && r.owner===profile.ID) {
      node(details,'p','Messages are visible to your assigned reviewer.');
    }
    else if(r.status==='Pending' && profile.manager && r.reviewer===profile.ID) {
      node(details,'p',demo?'Simulation · Approval checks ERP assignment, S/4HANA cost center and RAP leave overlaps.':'Approval checks ERP assignment, S/4HANA cost center and RAP leave overlaps.');
      $('noteLabel').hidden=false;button('Reject','reject','Rejected');button('Approve','approve');
    }
  }
  if(!$('editor').open)$('editor').showModal();
  $('editor').scrollTop=0;
}
$('fields').oninput=()=>{
  const start=fields.startsOn.value,end=fields.endsOn.value;
  if(!start||!end){$('estimate').textContent='';return}
  const days=weekdays(start,end).length;
  const released=editing&&selected.startsOn.slice(0,4)===start.slice(0,4)?selected.units:0;
  const left=balance(start.slice(0,4)).free+released-days;
  $('estimate').textContent=days?days+' workday(s) · '+left+' days remaining':'Choose a valid range within one year including a weekday.';
  if(days&&left<0)$('estimate').textContent='This exceeds your available allowance.';
  if(days&&requests.some(r=>r.owner===profile.ID&&active(r)&&r.ID!==selected?.ID&&r.startsOn<=end&&r.endsOn>=start))
    $('estimate').textContent='Dates overlap an existing request.';
};
form.onsubmit=async event=>{
  event.preventDefault();
  const action=event.submitter?.value||form.dataset.action;
  delete form.dataset.action;
  if(!action || form.dataset.busy)return;
  form.dataset.busy='1';
  const payload=selected?{ID:selected.ID,revision:selected.revision}:{};
  if(!selected||editing)Object.assign(payload,{kind:fields.kind.value,startsOn:fields.startsOn.value,endsOn:fields.endsOn.value,reason:fields.reason.value});
  else payload.note=fields.note.value;
  const buttons=form.querySelectorAll('button');
  buttons.forEach(b=>b.disabled=true);
  try {
    const saved=await api((demo?'/api/':base)+action,payload);
    $('editor').close();$('filter').selectedIndex=0;$('search').value='';
    const message=action==='comment'?'Message sent':action==='revise'?'Request updated':'Request saved · '+saved.status;
    await load(message,saved.startsOn);
    if(action==='comment'&&profile)openRequest(requests.find(r=>r.ID===saved.ID));
  } catch(e){$('error').textContent=e.message}
  finally{delete form.dataset.busy;buttons.forEach(b=>b.disabled=false)}
};
$('export').onclick=()=>{
  const lines=[['Employee','Type','Start','End','Workdays','Status'],...filtered().map(r=>
    [r.employee,r.kind,r.startsOn,r.endsOn,r.units,r.status])];
  const quote=x=>'"'+String(x).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"';
  const blob=new Blob([lines.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv'});
  const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='leave-requests.csv';
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
$('editor').oncancel=e=>{if(form.dataset.busy)e.preventDefault()};
$('close').onclick=()=>$('editor').close();
$('new').onclick=()=>openRequest(null);
$('prev').onclick=()=>{monday=shift(monday,-7);calendar()};
$('next').onclick=()=>{monday=shift(monday,7);calendar()};
$('filter').onchange=$('search').oninput=list;
$('year').onchange=render;
$('refresh').onclick=()=>load();
$('user').onchange=()=>{page='Overview';$('eventFilter').selectedIndex=0;$('sort').selectedIndex=0;$('year').replaceChildren();$('filter').selectedIndex=0;$('search').value='';load()};
$('reset').onclick=async()=>{
  if(!confirm('Replace local demo records with the original fictional examples?'))return;
  try{await api('/api/reset',{});$('user').onchange()}catch(e){$('notice').textContent=e.message}
};
(async()=>{
  if(document.querySelector('meta[name="local-demo"]')) {
    demo=true;
    const {users}=await api('/demo');
    for(const u of users)node($('user'),'option',u.displayName).value=u.ID;
    $('user').value='arjun';$('identity').hidden=$('reset').hidden=false;
    $('mode').textContent='Local SQLite demo · Fictional identities';
  } else $('mode').textContent='SAP CAP · OData V4';
  $('smallMode').textContent=$('mode').textContent;
  await load();
})().catch(e=>$('notice').textContent=e.message);