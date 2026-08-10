import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';

await mkdir('artifacts', {recursive: true});
const browser = await chromium.launch({headless: true});
const errors = [];

async function testPage(viewport, screenshot) {
  const page = await browser.newPage({viewport});
  page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
  page.on('pageerror', error => errors.push(`page: ${error.message}`));
  await page.goto('http://127.0.0.1:3100', {waitUntil: 'networkidle', timeout: 120_000});
  await page.waitForSelector('tbody tr', {timeout: 120_000});
  assert.equal(await page.locator('tbody tr').count(), 3);
  assert.match(await page.locator('main').textContent(), /zkl2333/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(overflow, 0);
  await page.screenshot({path: screenshot, fullPage: true});
  return page;
}

const desktop = await testPage({width: 1440, height: 1000}, 'artifacts/dashboard-desktop-v2.png');
await desktop.locator('tbody tr').first().click();
await desktop.waitForSelector('[role="dialog"]', {timeout: 120_000});
await desktop.getByText('房间概览', {exact: true}).waitFor({timeout: 120_000});
assert.match(await desktop.locator('[role="dialog"]').textContent(), /房间概览/);
await desktop.screenshot({path: 'artifacts/dashboard-room-detail-v2.png', fullPage: true});
await desktop.keyboard.press('Escape');
await desktop.locator('input[placeholder*="查询房间"]').fill('E44N28');
await desktop.locator('form').press('Enter');
await desktop.waitForSelector('[role="dialog"]', {timeout: 120_000});
await desktop.getByText('房间概览', {exact: true}).waitFor({timeout: 120_000});
assert.match(await desktop.locator('[role="dialog"]').textContent(), /E44N28/);
await desktop.close();

const mobile = await testPage({width: 390, height: 844}, 'artifacts/dashboard-mobile-v2.png');
await mobile.locator('tbody tr').first().click();
await mobile.waitForSelector('[role="dialog"]', {timeout: 120_000});
assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
await mobile.close();

await browser.close();
assert.deepEqual(errors, []);
console.log(JSON.stringify({desktopRooms: 3, detail: true, arbitraryRoom: true, mobileRooms: 3, overflow: 0, errors}));
