import { existsSync,copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
if(Number(process.versions.node.split('.')[0])<22)throw new Error('Use Node 22.15 or newer.');
if(!existsSync('.env'))copyFileSync('.env.example','.env');
for(const args of [['scripts/generate.mjs'],['scripts/migrate.mjs'],['scripts/run-ts.mjs','prisma/seed.ts']]){
  const result=spawnSync(process.execPath,args,{stdio:'inherit'});if(result.status!==0)process.exit(result.status??1);
}
console.log('TindEarn is ready. Run npm run dev.');
