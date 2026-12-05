import { chromium } from '/tmp/node_modules/playwright/index.mjs';

const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message.slice(0, 200)));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text().slice(0, 200)); });

// fresh context = cleared storage
await page.goto('http://localhost:4173/', { waitUntil: 'networkidle', timeout: 30000 });

const step = async (name) => console.log('---', name, '---');

await step('1. gate');
console.log('body:', (await page.evaluate(() => document.body.innerText.slice(0, 120))).replace(/\n+/g, ' | '));

await page.fill('input[type="password"]', '2438');
await page.click('button:has-text("Enter")');
await page.waitForTimeout(1200);

await step('2. account chooser');
console.log('body:', (await page.evaluate(() => document.body.innerText.slice(0, 260))).replace(/\n+/g, ' | '));

// Continue without an account
await page.click('button:has-text("Continue without an account")');
await page.waitForTimeout(800);

await step('3. guest enters app');
console.log('body:', (await page.evaluate(() => document.body.innerText.slice(0, 160))).replace(/\n+/g, ' | '));

// Reload: should stay in app (remembered guest)
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
await step('4. after reload (guest remembered)');
const afterReload = (await page.evaluate(() => document.body.innerText.slice(0, 160))).replace(/\n+/g, ' | ');
console.log('body:', afterReload);

// Settings: account section (desktop sidebar button)
const setBtn = page.locator('aside button:has-text("Settings")').first();
if (await setBtn.count()) await setBtn.click();
else { await page.click('button[aria-label="Open menu"]'); await page.click('aside button:has-text("Settings")'); }
await page.waitForTimeout(600);

await step('5. settings account section (guest)');
const settingsText = (await page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ');
console.log('has Account section:', settingsText.includes('Account'));
console.log('has Add an account:', settingsText.includes('Add an account'));

// Add an account (sign up) — email confirmation assumed off
await page.click('button:has-text("Add an account")');
await page.waitForTimeout(300);
await page.fill('input[type="email"]', 'nexus.e2e.test@gmail.com');
await page.fill('input[type="password"]', 'testpass123');
await page.click('button:has-text("Create account")');
await page.waitForTimeout(4000);

await step('6. after signup');
const afterSignup = (await page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ');
console.log('signed-in email shown:', afterSignup.includes('nexus.e2e.test@gmail.com'));
console.log('auth msg:', afterSignup.match(/Signed in as[^|]*|Almost there[^|]*|[^|]*wrong[^|]*/i)?.[0] ?? 'none');

// Sign out
const logoutBtn = page.locator('button:has-text("Log out")');
if (await logoutBtn.count()) {
  await logoutBtn.click();
  await page.waitForTimeout(1500);
  await step('7. after sign out');
  const afterSignout = (await page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ');
  console.log('back to guest prompt:', afterSignout.includes("continuing without an account") || afterSignout.includes('Add an account'));
} else {
  console.log('LOG OUT BUTTON NOT FOUND');
}

// Sign back in and delete the account
await page.click('button:has-text("Add an account")');
await page.waitForTimeout(300);
await page.fill('input[type="email"]', 'nexus.e2e.test@gmail.com');
await page.fill('input[type="password"]', 'testpass123');
await page.click('button:has-text("Sign in")');
await page.waitForTimeout(4000);
await step('8. signed back in, now delete account');
const reSigned = (await page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ');
console.log('email shown:', reSigned.includes('nexus.e2e.test@gmail.com'));

await page.click('button:has-text("Delete account")');
await page.waitForTimeout(300);
await page.click('button:has-text("Yes, delete it")');
await page.waitForTimeout(4000);
await step('9. after delete');
const afterDelete = (await page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ');
console.log('guest prompt back:', afterDelete.includes('Add an account') || afterDelete.includes('without an account'));
console.log('email gone:', !afterDelete.includes('nexus.e2e.test@gmail.com'));

console.log('page errors:', errors.length ? errors.join(' ;; ') : 'none');
await browser.close();
