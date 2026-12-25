const {cpSync,mkdirSync}=require('node:fs');
mkdirSync('router/resources',{recursive:true});
for(const file of ['index.html','main.js','style.css','inbox','worklist']) {
  cpSync('app/'+file,'router/resources/'+file,{recursive:true});
}
// Explicitly include the shared policy in the staged service module.
cpSync('lib','gen/srv/lib',{recursive:true});
