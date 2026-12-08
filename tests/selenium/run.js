const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Builder, By, until, logging } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
const output = path.resolve('test-results', new Date().toISOString().replace(/[:.]/g, '-'));
const results = [];
let driver;
const find = (selector) => driver.wait(until.elementLocated(By.css(selector)), 15000);
const visit = (route) => driver.get(new URL(route, base).href);

async function scenario(name, action) {
  const started = Date.now();
  try {
    await action();
    results.push({ name, status: 'passed', durationMs: Date.now() - started });
    console.log(`PASS ${name}`);
  } catch (error) {
    results.push({ name, status: 'failed', message: error.message, durationMs: Date.now() - started });
    console.error(`FAIL ${name}: ${error.message}`);
    try {
      await fs.writeFile(path.join(output, `${results.length}-failure.png`), await driver.takeScreenshot(), 'base64');
    } catch (captureError) {
      console.error(`Screenshot unavailable: ${captureError.message}`);
    }
  }
  try {
    const entries = await driver.manage().logs().get(logging.Type.BROWSER);
    await fs.appendFile(path.join(output, 'browser.jsonl'), `${JSON.stringify({ name, entries })}\n`);
  } catch (error) {
    await fs.appendFile(path.join(output, 'browser.jsonl'), `${JSON.stringify({ name, error: error.message })}\n`);
  }
}

async function main() {
  await fs.mkdir(output, { recursive: true });
  // Wait for the database-backed app, including hosts that need a cold start.
  const readyBy = Date.now() + 120000;
  let ready = false;
  while (Date.now() < readyBy) {
    try {
      const response = await fetch(new URL('/api/health', base), { signal: AbortSignal.timeout(10000) });
      if (response.ok) { ready = true; break; }
    } catch { /* Retry connection errors while the app starts. */ }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  if (!ready) throw new Error(`App health check failed at ${base}; start the app and database first.`);
  const options = new chrome.Options().addArguments('--window-size=1440,1000', '--disable-dev-shm-usage');
  if (process.env.HEADLESS !== 'false') options.addArguments('--headless=new');
  if (process.env.CI) options.addArguments('--no-sandbox');
  const preferences = new logging.Preferences();
  preferences.setLevel(logging.Type.BROWSER, logging.Level.ALL);
  options.setLoggingPrefs(preferences);
  try {
    driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();
    await scenario('Product extraction and prices', async () => {
      await visit('/shop');
      await find('.product-card');
      const products = [];
      for (const card of await driver.findElements(By.css('.product-card'))) {
        const name = await card.findElement(By.css('h3')).getText();
        const price = await card.findElement(By.css('.price')).getText();
        assert.ok(name.trim());
        assert.match(price, /\$[\d,]+\.\d{2}/);
        products.push({ name, price });
      }
      await fs.writeFile(path.join(output, 'products.json'), JSON.stringify(products, null, 2));
    });
    // This intentionally simple CSV has two columns with no embedded commas or quotes.
    const csv = await fs.readFile(path.join(__dirname, 'data/search.csv'), 'utf8');
    for (const row of csv.trim().split(/\r?\n/).slice(1)) {
      const [query, expected] = row.split(',');
      await scenario(`Search: ${query}`, async () => {
        await visit(`/shop?q=${encodeURIComponent(query)}`);
        if (expected === 'EMPTY') {
          assert.match(await (await find('.empty-state')).getText(), /No products found/);
        } else {
          await find('.product-card');
          const names = [];
          for (const title of await driver.findElements(By.css('.product-card h3'))) {
            names.push(await title.getText());
          }
          assert.ok(names.some((name) => name.toLowerCase().includes(expected.toLowerCase())),
            `Expected a product matching ${expected}; found: ${names.join(', ')}`);
        }
      });
    }
    await scenario('Guest cannot open admin dashboard', async () => {
      await visit('/admin');
      await driver.wait(until.urlContains('/admin/signin'), 15000);
      assert.equal(await (await find('h1')).getText(), 'Admin sign in');
    });
    await scenario('Sign-in requires email and password', async () => {
      await visit('/admin/signin');
      await (await find('form button')).click();
      assert.equal(await driver.executeScript('return document.querySelector("form").checkValidity()'), false);
      await driver.wait(until.urlContains('/admin/signin'), 1000);
    });
    await scenario('Cart persists and checkout validates card fields', async () => {
      await visit('/shop?stock=in');
      await find('.product-card button:not([disabled])');
      await driver.executeScript('localStorage.clear()');
      await driver.navigate().refresh();
      await (await find('.product-card button:not([disabled])')).click();
      await visit('/cart');
      await find('.cart-lines > li');
      await driver.navigate().refresh();
      await find('.cart-lines > li');
      await visit('/checkout');
      await (await find('.checkout-summary button')).click();
      await find('.field-error');
      assert.ok((await driver.getCurrentUrl()).endsWith('/checkout'));
    });
    await scenario('Repair booking requires day and time', async () => {
      await visit('/repairs/book');
      await (await find('input[type="radio"]')).click();
      await find('.day-strip');
      await (await find('.book-confirm')).click();
      assert.match(await (await find('[role="alert"]')).getText(), /choose a day and time/i);
    });
    await scenario('Tracking requires order number and email', async () => {
      await visit('/track');
      await (await find('.track-form button')).click();
      assert.equal(await driver.executeScript('return document.querySelector(".track-form").checkValidity()'), false);
    });
  } finally {
    await fs.writeFile(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
    if (driver) await driver.quit();
  }
  console.log(`Results: ${output}`);
  if (results.some((result) => result.status === 'failed')) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
