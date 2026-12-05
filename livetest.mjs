import { chromium } from '/tmp/node_modules/playwright/index.mjs';

const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
const failed = [];
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message.slice(0, 300)));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text().slice(0, 300)); });
page.on('requestfailed', r => failed.push('REQ FAIL: ' + r.url().slice(0, 120) + ' :: ' + (r.failure()?.errorText ?? '')));

const resp = await page.goto('https://hhs-calculator.bolt.host/', { waitUntil: 'networkidle', timeout: 45000 }).catch(e => {
  console.log('GOTO FAILED:', e.message.slice(0, 300));
  return null;
});
if (resp) {
  console.log('status:', resp.status());
  await page.waitForTimeout(2500);
  const body = await page.evaluate(() => document.body.innerText.slice(0, 300));
  const rootChildren = await page.evaluate(() => document.getElementById('root')?.children.length ?? -1);
  console.log('root children:', rootChildren);
  console.log('body text:', body.replace(/\n+/g, ' | ').slice(0, 250));
  console.log('page errors:', errors.length ? errors.join(' ;; ') : 'none');
  console.log('failed requests:', failed.length ? failed.join(' ;; ') : 'none');
}
await browser.close();
