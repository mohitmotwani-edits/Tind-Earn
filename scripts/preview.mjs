import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
mkdirSync('docs/screenshots',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await page.goto('http://localhost:3000');await page.locator('h1').waitFor();await page.screenshot({path:'docs/screenshots/landing-desktop.png',fullPage:true});
  await page.goto('http://localhost:3000/login');await page.getByRole('button',{name:'Student demo',exact:true}).click();await page.waitForURL('**/student/dashboard');await page.locator('h1').waitFor();await page.screenshot({path:'docs/screenshots/student-desktop.png',fullPage:true});
  await page.goto('http://localhost:3000/student/explore');await page.locator('.swipe-card').waitFor();await page.screenshot({path:'docs/screenshots/explore-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.querySelector('.sidebar')?.getBoundingClientRect().right<=1);await page.screenshot({path:'docs/screenshots/explore-mobile.png',fullPage:true});
  await page.goto('http://localhost:3000');await page.screenshot({path:'docs/screenshots/landing-mobile.png',fullPage:true});
  await page.setViewportSize({width:1440,height:1000});
  for(const [role,route] of [['Business','business/dashboard'],['Admin','admin/finance']]){
    await page.goto('http://localhost:3000/demo');await page.getByRole('button',{name:role+' demo',exact:true}).click();await page.waitForURL('**/'+role.toLowerCase()+'/dashboard');
    await page.goto('http://localhost:3000/'+route);await page.locator('h1').waitFor();await page.screenshot({path:'docs/screenshots/'+role.toLowerCase()+'-desktop.png',fullPage:true});
  }
  console.log('Screenshots written to docs/screenshots.');
}finally{await browser.close();}
