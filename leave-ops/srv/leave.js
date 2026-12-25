const verifyApproval = require('./sap');
const cds = require('@sap/cds');
const {SELECT, INSERT, UPDATE} = cds.ql;
const {change, Problem} = require('../lib/policy');

module.exports = class LeaveService extends cds.ApplicationService {
  async init() {
    const {People, Teams, Requests, Events} = cds.entities('leave');
    async function identity(req) {
      const person = await SELECT.one.from(People).where({ID:req.user.id});
      if (!person) return req.reject(403, 'Employee profile missing.');
      return {...person, manager:req.user.is('Manager')};
    }
    this.on('profile', identity);
    for (const action of ['submit','withdraw','approve','reject','revise','comment']) {
      this.on(action, async req => {
        const actor = await identity(req);
        // Do not hold a HANA lock during outbound OData calls.
        let verified, receipt;
        if (action === 'approve') {
          const snapshot = await SELECT.from(Requests).where({team:actor.team});
          try {
            verified = change(actor,snapshot,action,req.data).row;
            const owner = await SELECT.one.from(People).where({ID:verified.owner,team:actor.team});
            receipt = await verifyApproval(verified,owner?.personnel);
          } catch(error) {
            if (error instanceof Problem) return req.reject(error.status,error.message);
            throw error;
          }
        }
        // CAP supplies the request transaction. Serialize team capacity checks on HANA.
        if (cds.db.kind === 'hana') {
          const team = await SELECT.one.from(Teams).where({ID:actor.team}).forUpdate();
          if (!team) return req.reject(409,'Team configuration missing.');
        }
        const current = await SELECT.from(Requests).where({team:actor.team});
        try {
          const {row,event} = change(actor,current,action,req.data);
          if (verified) {
            if (['owner','startsOn','endsOn','revision'].some(field=>row[field]!==verified[field]))
              return req.reject(409,'Request changed during verification.');
            row.verification=event.verification=receipt;
          }
          if (action === 'submit') await INSERT.into(Requests).entries(row);
          else {
            const patch={status:row.status,revision:row.revision,verification:receipt||null};
            if(action==='revise') {
              for(const field of ['startsOn','endsOn','units','kind','reason'])patch[field]=row[field];
            }
            const count = await UPDATE(Requests).set(patch)
              .where({ID:row.ID,revision:req.data.revision,status:'Pending'});
            if (!count) return req.reject(409,'Request changed. Refresh the list.');
          }
          await INSERT.into(Events).entries(event);
          return row;
        } catch (error) {
          if (error instanceof Problem) return req.reject(error.status,error.message);
          throw error;
        }
      });
    }
    return super.init();
  }
};