import { test,expect,request } from '@playwright/test';
const origin=process.env.TINDEARN_TEST_ORIGIN||'http://localhost:3100';
const headers={Origin:origin,'x-tindearn-client':'web'};
test('administrators record operating costs without changing wallet balances or planning reserves',async({browser})=>{
  const context=await browser.newContext(),page=await context.newPage();
  const student=await request.newContext({baseURL:origin,extraHTTPHeaders:headers});
  try{
    await student.post('/api/auth/demo',{data:{role:'student'}});
    const body={action:'expense',value:{category:'Hosting',description:'Unauthorized expense',kind:'FIXED',amountPaise:1000,incurredAt:new Date().toISOString()},note:'Unauthorized cost test'};
    expect((await student.post('/api/admin',{data:body})).status()).toBe(403);
    await page.goto(origin+'/demo');await page.getByRole('button',{name:'Admin demo',exact:true}).click();await expect(page).toHaveURL(/\/admin\/dashboard/);
    await page.goto(origin+'/admin/finance');await expect(page.getByRole('button',{name:'Record demo expense'})).toBeVisible();
    const before=await (await page.request.get(origin+'/api/state')).json();
    await page.getByRole('button',{name:'Record demo expense'}).click();
    await page.getByLabel('Expense description').fill('Fictional browser-tested hosting cost');
    await page.getByLabel('Expense amount (₹)').fill('25');
    await page.getByRole('button',{name:'Record expense',exact:true}).click();
    await expect(page.getByRole('status').filter({hasText:'Demonstration expense recorded'})).toBeVisible();
    await page.reload();await expect(page.getByText('Fictional browser-tested hosting cost',{exact:true})).toBeVisible();
    const after=await (await page.request.get(origin+'/api/state')).json();
    expect(after.finance.operatingExpenses).toBe(before.finance.operatingExpenses+2500);
    expect(after.finance.operatingProfit).toBe(before.finance.operatingProfit-2500);
    expect(after.finance.contribution).toBe(before.finance.contribution);
    expect(after.wallet.balancePaise).toBe(before.wallet.balancePaise);
    expect(after.auditLogs.some((a:{action:string})=>a.action==='expense')).toBe(true);
    const reserved=await page.request.post(origin+'/api/admin',{headers,data:{...body,value:{...body.value,category:'Settlement reserve'}}});
    expect(reserved.status()).toBe(400);
  }finally{await context.close();await student.dispose();}
});
