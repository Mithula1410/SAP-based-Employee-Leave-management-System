'use strict';
// Only for explicitly selected simulations. No fallback on remote errors.
function simulatedRead(personnel) {
  const center={ControllingArea:'1000',CostCenter:'0000004711'};
  return destination=>{
    switch(destination) {
      case 'LEAVE_ERP': return {d:{results:[{PersonnelNumber:personnel,...center}]}};
      case 'LEAVE_S4': return {d:{results:[center]}};
      case 'LEAVE_RAP': return {value:[]};
      default: throw Error('Unknown destination');
    }
  };
}
module.exports={simulatedRead};