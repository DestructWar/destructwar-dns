// Captures the interface with generated sample data only.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { launch, sleep } from './lib/cdp.js';
import { start } from '../server/index.js';

const out = path.resolve(import.meta.dirname, '../docs/screenshots');
await mkdir(out, { recursive: true });
const [browser, app] = await Promise.all([launch(), start({ sample: true })]);
try {
  const page = await browser.newPage({ width: 1440, height: 860, scale: 1.5 });
  const shot = async (name) => {
    await page.evaluate('document.fonts.ready.then(() => true)');
    await sleep(500);
    await writeFile(path.join(out, `${name}.png`), await page.screenshot());
  };
  await page.goto(app.url);
  await page.waitFor("document.body.dataset.ready === 'true'");
  await page.click('#run');
  await page.waitFor("document.body.dataset.tested === 'true'", 20000);
  await page.hover(5, 5);
  await shot('compare');
  await page.click('.res.best .btn');
  await page.waitFor("document.querySelector('.adapter input')?.value");
  await page.click('.adapter form .btn.primary');
  await page.waitFor("document.querySelector('dialog[open] pre')");
  await shot('change');
  await page.click('dialog footer .btn:not(.primary)');
  await page.click('#nav [data-value="cache"]');
  await page.waitFor("document.querySelector('#cache-rows tr')");
  await page.hover(5, 5);
  await shot('cache');
} finally {
  await browser.close();
  await app.close();
}
