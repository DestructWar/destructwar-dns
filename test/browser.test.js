import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, findBrowser } from '../scripts/lib/cdp.js';
import { start } from '../server/index.js';

const skip = findBrowser() ? false : 'no Chromium based browser';
/** @type {any} */ let browser;
/** @type {any} */ let app;
/** @type {any} */ let page;
before(async () => {
  if (skip) return;
  [browser, app] = await Promise.all([launch(), start({ sample: true })]);
  page = await browser.newPage();
  await page.goto(app.url);
  await page.waitFor("document.body.dataset.ready === 'true'");
});
after(async () => {
  await browser?.close();
  await app?.close();
});
test('compares servers and ranks the fastest first', { skip }, async () => {
  await page.click('#run');
  await page.waitFor("document.body.dataset.tested === 'true'", 20000);
  assert.equal(await page.evaluate("document.querySelectorAll('.res[data-ip]').length"), 6);
  assert.equal(await page.evaluate("document.querySelector('.res.best').dataset.ip"), '198.51.100.10');
});
test('shows the exact command, applies after confirmation and restores', { skip }, async () => {
  await page.click('.res.best .btn');
  await page.waitFor("document.querySelector('.adapter input')?.value.startsWith('198.51.100.10')");
  await page.click('.adapter form .btn.primary');
  await page.waitFor("document.querySelector('dialog[open] pre')");
  assert.match(await page.evaluate("document.querySelector('dialog pre').textContent"), /Set-DnsClientServerAddress/);
  await page.click('dialog footer .btn:not(.primary)');
  await page.waitFor("!document.querySelector('dialog')");
  assert.equal(await page.evaluate("document.querySelector('[data-restore]')"), null);
  await page.click('.adapter form .btn.primary');
  await page.waitFor("document.querySelector('dialog[open] pre')");
  await page.click('dialog footer .btn.primary');
  await page.waitFor("document.querySelector('[data-restore]')");
  assert.match(await page.evaluate("document.querySelector('.now').textContent"), /198\.51\.100\.11/);
  await page.click('[data-restore]');
  await page.waitFor("document.querySelector('dialog[open] pre')");
  await page.click('dialog footer .btn.primary');
  await page.waitFor(
    "!document.querySelector('[data-restore]') && document.querySelector('.now')?.textContent.includes('192.0.2.1')",
  );
});
test('lists and filters the cache', { skip }, async () => {
  await page.click('#nav [data-value="cache"]');
  await page.waitFor("document.querySelectorAll('#cache-rows tr').length > 10");
  await page.fill('#cache-q', 'mail');
  assert.equal(await page.evaluate("document.querySelectorAll('#cache-rows tr').length"), 2);
});
test('no errors and no request leaves the local server', { skip }, () => {
  assert.deepEqual(page.errors, []);
  assert.deepEqual(
    page.requests.filter((/** @type {string} */ u) => !u.startsWith(app.origin) && !/^(data|blob):/.test(u)),
    [],
  );
});
