import { defineConfig } from '@playwright/test';
const runId=process.env.TINDEARN_QA_RUN_ID||'direct';
const origin=process.env.TINDEARN_TEST_ORIGIN||'http://localhost:3100';
process.env.DATABASE_URL='file:./e2e-'+runId+'.db';
process.env.DEMO_MODE='true';
export default defineConfig({
  outputDir:'.qa-results/'+runId,testDir:'./tests',testMatch:'api-workflows.spec.ts',workers:1,fullyParallel:false,
  timeout:300000,expect:{timeout:15000},reporter:'list',
  use:{baseURL:origin,channel:'chrome',actionTimeout:15000,navigationTimeout:60000,extraHTTPHeaders:{Origin:origin,'x-tindearn-client':'web'},trace:'retain-on-failure',screenshot:'only-on-failure'}
});
