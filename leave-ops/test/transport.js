// Exercise the same request listener where outbound loopback is unavailable.
const {Readable}=require('node:stream');
module.exports=function dispatch(server,url,options={}) {
  const address=new URL(url);
  const request=Object.assign(Readable.from(options.body?[options.body]:[]),{
    headers:{host:address.host,...Object.fromEntries(new Headers(options.headers))},
    method:options.method||'GET',url:address.pathname+address.search
  });
  return new Promise((resolve,reject)=>{
    let status,headers={};
    const response={
      setHeader(name,value){headers[name]=value},
      writeHead(code,metadata){status=code;Object.assign(headers,metadata)},
      end(data){resolve(new Response(data,{status,headers}))}
    };
    Promise.resolve(server.listeners('request')[0](request,response)).catch(reject);
  });
};