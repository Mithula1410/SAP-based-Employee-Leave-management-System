const actors = [
  ['maya','Maya Sen'],['arjun','Arjun Rao'],['nina','Nina Kapoor'],
  ['dev','Dev Iyer'],['leah','Leah Roy'],['omar','Omar Ali']
].map(([ID,displayName]) => ({ID,displayName,manager:ID==='arjun',team:'Product',
  reviewer:ID==='arjun'?'':'arjun',allowance:20}));
function seed(save) {
  const now = new Date();
  const monday = new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()+8));
  monday.setUTCDate(monday.getUTCDate() + (8-monday.getUTCDay())%7);
  if (monday.getUTCMonth()===11 && monday.getUTCDate()>10) {
    monday.setUTCFullYear(monday.getUTCFullYear()+1,0,1);
    monday.setUTCDate(monday.getUTCDate()+(8-monday.getUTCDay())%7);
  }
  const day = offset => new Date(+monday+offset*86400000).toISOString().slice(0,10);
  const data = [
    [2,1,3,'Annual','Family holiday','approve','Handover confirmed.'],
    [0,0,2,'Annual','Visiting family'],
    [3,4,4,'Personal','Appointment'],
    [4,7,8,'Annual','Travel'],
    [5,9,10,'Annual','Short break','approve','Release work covered.'],
    [0,14,15,'Personal','Personal commitments','reject','Please reschedule after the release.']
  ];
  for(const [index,start,end,kind,reason,action,note] of data) {
    const row=save(actors[index],'submit',{kind,reason,startsOn:day(start),endsOn:day(end)});
    if(action) save(actors[1],action,{ID:row.ID,revision:1,note});
  }
}
module.exports={actors,seed};