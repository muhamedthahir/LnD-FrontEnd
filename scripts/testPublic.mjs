import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { publicPages, origin } from '../src/public/catalog.js'

const read = path => readFileSync('dist/' + path, 'utf8')
test('search files list only public pages', () => {
  assert.match(read('robots.txt'), new RegExp('Sitemap: ' + origin + '/sitemap.xml'))
  const urls = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])
  assert.deepEqual(urls, publicPages.map(page => origin + page.path))
  assert.equal(new Set(urls).size, urls.length)
})
for (const page of publicPages) {
  test('crawler-readable page ' + page.path, () => {
    const html = read(page.slug ? page.path.slice(1) : 'index.html')
    assert.ok(html.includes('rel="canonical" href="' + origin + page.path + '"'))
    assert.ok(html.includes('name="description"'))
    assert.equal(html.match(/<h1>/g)?.length, 1)
    assert.doesNotMatch(html, /noindex|type="password"|\/api\//)
    const schema = JSON.parse(html.match(/type="application\/ld\+json">(.+?)<\/script>/)[1])
    assert.equal(schema.url, origin + page.path)
    assert.equal(schema['@type'], page.slug ? 'Course' : 'WebSite')
    for (const other of publicPages.filter(item => item.slug)) {
      assert.equal(html.includes('href="' + other.path + '"'), other.slug !== page.slug)
    }
  })
}
