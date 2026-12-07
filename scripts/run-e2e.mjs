import { randomUUID,randomInt } from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { writeFileSync,readFileSync,existsSync,unlinkSync } from 'node:fs';
const runId=randomUUID().slice(0,8),port=String(20000+randomInt(10000));
const origin='http://localhost:'+port;
const key=randomUUID();
const distDir='.next-e2e/'+runId,tsconfig='tsconfig.e2e-'+runId+'.json';
const originalNextEnv=readFileSync('next-env.d.ts','utf8');
writeFileSync(tsconfig,JSON.stringify({extends:'./tsconfig.json',include:['next-env.d.ts','app/**/*.ts','app/**/*.tsx','components/**/*.ts','components/**/*.tsx','lib/**/*.ts','services/**/*.ts','types/**/*.ts','next.config.ts',distDir+'/types/**/*.ts',distDir+'/dev/types/**/*.ts'],exclude:['node_modules','.qa-results']},null,2));
const env={...process.env,TINDEARN_QA_RUN_ID:runId,TINDEARN_TEST_PORT:port,TINDEARN_TEST_ORIGIN:origin,TINDEARN_TEST_SHUTDOWN_KEY:key,APP_ORIGIN:origin,DATABASE_URL:'file:./e2e-'+runId+'.db',DEMO_MODE:'true',TINDEARN_DIST_DIR:distDir,TINDEARN_TEST_TSCONFIG:tsconfig,NODE_ENV:'development'};
const server=spawn(process.execPath,['scripts/e2e-server.mjs'],{stdio:'inherit',env,windowsHide:true});
const serverExit=new Promise(resolve=>server.once('exit',resolve));
let tests;
let exitCode=1;
async function cleanup(){
  try{await fetch(origin+'/__tindearn_test_shutdown',{method:'POST',headers:{'x-tindearn-test-key':key},signal:AbortSignal.timeout(3000)});}catch{}
  await Promise.race([serverExit,delay(10000,undefined,{ref:false}).then(()=>{server.kill();})]);
  if(existsSync(tsconfig))unlinkSync(tsconfig);
  if(readFileSync('next-env.d.ts','utf8').includes(distDir))writeFileSync('next-env.d.ts',originalNextEnv);
}
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{tests?.kill();void cleanup();});
try{
  let ready=false;
  for(let i=0;i<180;i++){
    if(server.exitCode!==null)throw new Error('Test server exited before readiness.');
    try{const response=await fetch(origin+'/api/health',{signal:AbortSignal.timeout(2000)});if(response.ok){ready=true;break;}}catch{}
    await delay(500);
  }
  if(!ready)throw new Error('Test server did not become ready.');
  tests=spawn(process.execPath,['node_modules/@playwright/test/cli.js','test',...process.argv.slice(2)],{stdio:'inherit',env,windowsHide:true});
  exitCode=await new Promise((resolve,reject)=>{tests.once('exit',code=>resolve(code??1));tests.once('error',reject);});
}catch(error){console.error(error.message);}finally{await cleanup();process.exitCode=exitCode;}
