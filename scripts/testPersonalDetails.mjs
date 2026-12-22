// Run with Playwright on NODE_PATH and Chrome installed, from the frontend root.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const { chromium } = createRequire(import.meta.url)('playwright');
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    loader: 'jsx',
    contents: `
      import { createRoot } from 'react-dom/client';
      import PersonalDetails from './src/features/PersonalDetails/PersonalDetails.jsx';
      createRoot(document.getElementById('app')).render(<PersonalDetails />);
    `
  },
  bundle: true,
  jsx: 'automatic',
  write: false,
  plugins: [{
    name: 'profile-context',
    setup(builder) {
      builder.onResolve({ filter: /ApiContext$|^react-router-dom$/ }, ({ path }) => ({ path, namespace: 'stub' }));
      builder.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
        contents: `
          export const useApi = () => ({ apiBaseUrl: '', accessToken: 'mock' });
          export const useNavigate = () => () => {};
          export const useOutletContext = () => ({ user: { id: 1 } });
        `
      }));
    }
  }]
});

const required = { mobile_number: '9876543210', gender: 'other', city: 'Pune', state: 'Maharashtra', country: 'India' };
async function openProfile(t, handleRequest) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.route('https://profile.test/', route => route.fulfill({ contentType: 'text/html', body: '<div id="app"></div>' }));
  await page.route('**/api/user-details/me', handleRequest);
  await page.goto('https://profile.test/');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  return page;
}

test('failed and malformed reads block submission until retry, then a slow save preserves the picture', async t => {
  const details = { ...required, profile_picture_url: '/picture.png', user_id: 1, date_of_birth: '2001-05-16T00:00:00Z' };
  const reads = [{ status: 500 }, { json: {} }, { json: { details } }];
  const writes = [];
  const pending = Promise.withResolvers();
  const page = await openProfile(t, async route => {
    if (route.request().method() === 'GET') return route.fulfill(reads.shift());
    writes.push(route.request().postDataJSON());
    await pending.promise;
    await route.fulfill({ json: {} });
  });
  for (let i = 0; i < 2; i++) {
    await page.locator('[role=alert]:focus').waitFor();
    assert.equal(await page.locator('form').count(), 0);
    await page.keyboard.press('Enter');
    assert.equal(writes.length, 0);
    await page.getByText('Retry').click();
  }
  await page.locator('#city').fill('Mumbai');
  await page.getByText('Save Changes').click();
  await page.locator('form[aria-busy=true]').waitFor();
  assert.equal(await page.locator('form :is(input, textarea, select, button):enabled').count(), 0);
  await page.locator('form').evaluate(form => form.requestSubmit());
  pending.resolve();
  await page.getByRole('status').waitFor();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].city, 'Mumbai');
  assert.equal(writes[0].profile_picture_url, details.profile_picture_url);
  assert.equal(writes[0].date_of_birth, '2001-05-16');
  assert.equal('user_id' in writes[0], false);
  await page.locator('#bio').fill('New bio');
  assert.equal(await page.getByRole('status').count(), 0);
});

test('first-time null details allow saving and a failed save leaves edits intact for retry', async t => {
  const writes = [];
  const page = await openProfile(t, route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { details: null } });
    writes.push(route.request().postDataJSON());
    return route.fulfill(writes.length === 1 ? { status: 500, body: 'Unavailable' } : { json: {} });
  });
  for (const [name, value] of Object.entries(required)) {
    const field = page.locator('#' + name);
    if (name === 'gender') await field.selectOption(value);
    else await field.fill(value);
  }
  await page.getByText('Save Changes').click();
  await page.locator('[role=alert]:focus').waitFor();
  assert.equal(await page.locator('#city').inputValue(), required.city);
  await page.getByText('Save Changes').click();
  await page.getByRole('status').waitFor();
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1], writes[0]);
  assert.equal(writes[1].profile_picture_url, null);
});
