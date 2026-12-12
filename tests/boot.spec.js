const { test, expect } = require('@playwright/test');

// The loading screen of index.html: what the player gets when the connection is bad.

test('the loading screen goes away once every script has run', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__dino);
  await expect(page.locator('#loader')).toHaveCount(0);
});

// core: nothing runs at all; data: the splash would draw but ignore taps; main: the last file
for (const name of ['core', 'data', 'main']) {
  test(`a failed download of js/${name}.js offers a retry that starts the game`, async ({ page }) => {
    await page.route(`**/js/${name}.js`, route => route.abort());
    await page.goto('/');
    await expect(page.locator('#loaderText')).toHaveText('Oje, das Internet wackelt!');
    await page.unroute(`**/js/${name}.js`);
    await page.locator('#loaderRetry').click();
    await page.waitForFunction(() => window.__dino);
    await expect(page.locator('#loader')).toHaveCount(0);
  });
}

test('a hanging download offers a retry after 20 s and still starts if the file arrives', async ({ page }) => {
  await page.clock.install();
  let held = null;
  await page.route('**/js/quiz.js', route => { held = route; });
  await page.goto('/', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.bootDone);
  await expect(page.locator('#loaderText')).toHaveText('Der Dino kommt gleich …');
  await expect(page.locator('#loaderRetry')).toBeHidden();
  await page.clock.fastForward(21000);
  await expect(page.locator('#loaderRetry')).toBeVisible();
  await expect.poll(() => !!held).toBe(true);
  await held.continue();
  await expect(page.locator('#loader')).toHaveCount(0);
});
