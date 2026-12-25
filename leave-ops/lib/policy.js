'use strict';
const { randomUUID } = require('node:crypto');

class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function check(value, message, status = 400) {
  if (!value) throw new Problem(status, message);
}
function clean(value, limit = 240) {
  check(typeof value === 'string' && value.trim().length <= limit, 'Check the text and its length.');
  return value.trim();
}
function daysBetween(start, end) {
  for (const value of [start, end]) {
    check(typeof value === 'string' && /^20\d\d-\d\d-\d\d$/.test(value)
      && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value,
      'Choose valid dates between 2000 and 2099.');
  }
  check(start <= end, 'End date must be on or after the start date.');
  check(start.slice(0,4) === end.slice(0,4), 'Split requests that span two calendar years.');
  const days = [];
  for (let t = Date.parse(start); t <= Date.parse(end); t += 86400000) {
    const date = new Date(t);
    if (![0,6].includes(date.getUTCDay())) days.push(date.toISOString().slice(0,10));
  }
  check(days.length, 'Select at least one weekday.');
  return days;
}
const active = r => ['Pending','Approved'].includes(r.status);
const visible = (actor, row) => row.owner === actor.ID || (actor.manager && row.reviewer === actor.ID);
function balance(person, rows, year) {
  const own = rows.filter(r => r.owner === person.ID && r.startsOn.startsWith(year + '-'));
  const total = state => own.filter(r => r.status === state).reduce((sum,r) => sum+r.units,0);
  const used = total('Approved'), held = total('Pending');
  return {year,used,held,available:person.allowance-used-held};
}
function coverage(row, rows) {
  const others = rows.filter(r => r.ID !== row.ID && r.team === row.team && r.status === 'Approved');
  return daysBetween(row.startsOn,row.endsOn).filter(day =>
    others.some(r => r.startsOn <= day && day <= r.endsOn));
}
function change(actor, rows, action, input, now = new Date()) {
  const today = now.toISOString().slice(0,10);
  let row, note = '';
  let previous;
  if(action !== 'submit') {
    check(['approve','reject','withdraw','revise','comment'].includes(action),'Unknown action.');
    previous=rows.find(r=>r.ID===input.ID && visible(actor,r));
    check(previous,'Request not found.',404);
    const owner=previous.owner===actor.ID;
    check(action==='comment' || (['withdraw','revise'].includes(action) ? owner :
      !owner && actor.manager && previous.reviewer===actor.ID),'This action requires a different user.',403);
    check(previous.status==='Pending' && previous.revision===input.revision,
      'This request changed. Refresh before continuing.',409);
  }
  if (action === 'submit' || action === 'revise') {
    const otherRows=previous?rows.filter(r=>r.ID!==previous.ID):rows;
    const {kind,startsOn,endsOn} = input;
    check(['Annual','Personal'].includes(kind), 'Choose annual or personal leave.');
    const units = daysBetween(startsOn,endsOn).length;
    check(startsOn >= today, 'Requests cannot start in the past.');
    check(actor.reviewer && actor.reviewer !== actor.ID, 'No independent reviewer is assigned.', 403);
    check(!otherRows.some(r => active(r) && r.owner === actor.ID &&
      r.startsOn <= endsOn && r.endsOn >= startsOn), 'Dates overlap an active request.',409);
    check(balance(actor,otherRows,startsOn.slice(0,4)).available >= units, 'Insufficient available days.',409);
    row = {ID:randomUUID(), team:actor.team, owner:actor.ID, employee:actor.displayName,
      reviewer:actor.reviewer, kind, startsOn, endsOn, units, reason:clean(input.reason ?? ''),
      status:'Pending', revision:1};
    if(previous) {
      check(previous.reviewer===actor.reviewer && previous.team===actor.team,'Assignment changed. Withdraw and submit again.',409);
      check(['kind','startsOn','endsOn','reason'].some(field=>previous[field]!==row[field]),'No changes to save.');
      row.ID=previous.ID;
      row.revision=previous.revision+1;
      note='Previous request · '+previous.kind+' · '+previous.startsOn+' to '+previous.endsOn;
    }
  } else if(action==='comment') {
    note=clean(input.note??'');
    check(note,'Write a message before sending.');
    row={...previous,revision:previous.revision+1};
  } else {
    note = clean(input.note ?? '');
    if (action === 'reject') check(note, 'Give the employee a reason for rejection.');
    if (action === 'approve' && coverage(previous,rows).length)
      check(note, 'Add a coverage plan for overlapping approved absences.');
    row = {...previous,status:{approve:'Approved',reject:'Rejected',withdraw:'Withdrawn'}[action],
      revision:previous.revision+1};
  }
  const event = {ID:randomUUID(),requestID:row.ID,owner:row.owner,reviewer:row.reviewer,
    actor:actor.ID,occurredAt:now.toISOString(),state:row.status,operation:action,note,revision:row.revision};
  return {row,event};
}
module.exports = {Problem,check,change,balance,visible,coverage,daysBetween};