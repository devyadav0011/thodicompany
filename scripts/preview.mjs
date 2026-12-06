import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import worker from '../dist/server/index.js';
import {testDB} from '../test/db.mjs';
const env={DB:testDB(),THODI_DEV_PILOT:'1'};
const arg=process.argv.indexOf('--port');
const port=Number(process.env.PORT||(arg>=0&&process.argv[arg+1])||5173);
createServer(async (incoming,outgoing)=>{
 try{
  const origin='http://'+incoming.headers.host;
  const req=new Request(origin+incoming.url,{method:incoming.method,headers:incoming.headers,...(['GET','HEAD'].includes(incoming.method)?{}:{body:Readable.toWeb(incoming),duplex:'half'})});
  const res=await worker.fetch(req,env);
  outgoing.writeHead(res.status,[...res.headers].flat());
  outgoing.end(Buffer.from(await res.arrayBuffer()));
 }catch{outgoing.writeHead(500);outgoing.end('Preview error');}
}).listen(port,'0.0.0.0',()=>console.log('Preview ready on port '+port));
