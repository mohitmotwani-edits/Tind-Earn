import { spawnSync } from 'node:child_process';
import path from 'node:path';
// Client generation uses bundled WASM. These overrides prevent downloads of unused native engines.
const env={...process.env,PRISMA_SCHEMA_ENGINE_BINARY:path.resolve('node_modules/prisma/build/schema_engine_bg.wasm'),PRISMA_QUERY_ENGINE_LIBRARY:path.resolve('node_modules/prisma/build/query_compiler_bg.sqlite.wasm')};
const result=spawnSync(process.execPath,['node_modules/prisma/build/index.js','generate'],{stdio:'inherit',env});
process.exit(result.status??1);
