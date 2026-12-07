import next from 'next';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
const port=Number(process.env.TINDEARN_TEST_PORT);
const key=process.env.TINDEARN_TEST_SHUTDOWN_KEY;
if(!port||!key||!process.env.DATABASE_URL?.includes('e2e-'))throw new Error('This server is exclusively for isolated E2E fixtures. Use npm run test:e2e.');
for(const args of [['scripts/migrate.mjs'],['scripts/run-ts.mjs','prisma/seed.ts']]){
  const result=spawnSync(process.execPath,args,{stdio:'inherit',env:process.env,windowsHide:true});if(result.status!==0)process.exit(result.status??1);
}
const app=next({dev:true,hostname:'localhost',port,webpack:true});
await app.prepare();
const handle=app.getRequestHandler();
let closing=false;
const server=createServer((req,res)=>{
  if(req.url==='/__tindearn_test_shutdown'&&req.method==='POST'&&req.headers['x-tindearn-test-key']===key){
    res.writeHead(200,{'Content-Type':'application/json'});res.end('{"closing":true}');
    setTimeout(()=>void close(),50);return;
  }
  handle(req,res);
});
server.on('upgrade',(req,socket,head)=>app.getUpgradeHandler()(req,socket,head));
async function close(){
  if(closing)return;closing=true;
  const deadline=setTimeout(()=>process.exit(0),8000);deadline.unref();
  server.closeAllConnections();server.close();
  try{await app.close();}finally{process.exit(0);}
}
process.on('SIGINT',()=>void close());process.on('SIGTERM',()=>void close());
server.listen(port,()=>console.log('Isolated TindEarn test server ready on port '+port));
