// Run with node --test scripts/testBulkResetModal.mjs and playwright-core + Chrome available.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'

const { chromium } = createRequire(import.meta.url)('playwright-core')

test('bulk reset only posts credentials entered for the current group', async t => {
  const { outputFiles } = await build({
    stdin: { loader: 'jsx', resolveDir: process.cwd(), contents: `
      import { createRoot } from 'react-dom/client'
      import BulkResetModal from './src/features/admin/Users/BulkResetModal.jsx'
      window.reads = []
      window.posts = []
      function request(path, options) {
        if (options.method === 'POST') {
          posts.push(JSON.parse(options.body))
          return Promise.resolve(Response.json({}))
        }
        return new Promise(resolve => reads.push({path, resolve}))
      }
      createRoot(document.getElementById('root')).render(
        <BulkResetModal apiBaseUrl="/mock" request={request} onClose={() => {}} onSuccess={() => {}} />
      )
    ` },
    jsx: 'automatic', bundle: true, write: false,
  })
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(4000)
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  await page.setContent('<div id="root"></div>')
  await page.addScriptTag({ content: outputFiles[0].text })
  const group = page.locator('#bulk-group')
  const search = page.locator('#bulk-group-search')
  const passwords = page.locator('input[type="password"]')
  const groups = ['North', 'South'].map((college_name, id) => ({
    id: id + 1, name: 'Class A', college_name, member_count: 6,
  }))
  const respond = async (index, data, status = 200) => {
    await page.waitForFunction(i => window.reads.length > i, index)
    await page.evaluate(({ index, data, status }) => {
      window.reads[index].resolve(Response.json(data, { status }))
    }, { index, data, status })
  }
  const fillPasswords = async value => {
    await passwords.first().fill(value)
    await passwords.last().fill(value)
  }
  const assertCleared = async () => {
    assert.deepEqual(await passwords.evaluateAll(fields => fields.map(field => field.value)), ['', ''])
    await page.locator('form').dispatchEvent('submit')
    assert.deepEqual(await page.evaluate(() => window.posts), [])
  }

  await respond(0, { groups, total: 51 })
  await group.selectOption('1')
  await fillPasswords('previous')
  await search.fill('Class')
  assert.equal(await group.isDisabled(), true)
  assert.equal(await group.locator('option').count(), 1)
  await assertCleared()
  await page.clock.runFor(249)
  assert.equal(await page.evaluate(() => window.reads.length), 1)
  await page.clock.runFor(1)
  await page.waitForFunction(() => window.reads.length === 2)
  await search.fill('Class A')
  await respond(1, { groups: [groups[0]], total: 1 })
  await page.clock.runFor(250)
  assert.equal(await group.locator('option').count(), 1)
  await respond(2, { groups, total: 51 })
  await group.selectOption('1')
  await fillPasswords('previous')
  await page.getByText('Next groups').click()
  await respond(3, { error: 'Page failed' }, 500)
  await page.getByText('Page failed').waitFor()
  assert.equal(await group.locator('option').count(), 1)
  await assertCleared()
  await page.getByText('Retry').click()
  await respond(4, { groups, total: 52 })
  assert.match(await page.evaluate(() => window.reads[4].path), /offset=50/)
  await group.selectOption('1')
  await fillPasswords('previous')
  await group.selectOption('2')
  assert.match(await page.getByRole('status').innerText(), /Class A — South/)
  await assertCleared()
  await fillPasswords('new-secret')
  await page.locator('button[type="submit"]').click()
  assert.deepEqual(await page.evaluate(() => window.posts), [{ groupId: 2, password: 'new-secret' }])
})
