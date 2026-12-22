import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { origin, publicPages } from '../src/public/catalog.js'
import { metadata } from '../src/public/metadata.js'

const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const template = await readFile('dist/index.html', 'utf8')
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom'
})
try {
  const { default: Welcome } = await vite.ssrLoadModule('/src/public/Welcome.jsx')
  await mkdir('dist/learn', { recursive: true })
  for (const page of publicPages) {
    const { url, tags, schema } = metadata(page)
    const head = [
      `<title>${escape(page.title)}</title>`,
      `<link data-zen-seo rel="canonical" href="${escape(url)}">`,
      ...Object.entries(tags).map(([key, value]) =>
        `<meta data-zen-seo ${key.startsWith('og:') ? 'property' : 'name'}="${key}" content="${escape(value)}">`),
      `<script data-zen-seo type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>`
    ].join('\n    ')
    const body = renderToStaticMarkup(React.createElement(Welcome, { course: page.slug ? page : undefined }))
    const html = template.replace('<title>CampusZen</title>', () => head)
      .replace('<div id="root"></div>', () => '<div id="root">' + body + '</div>')
    if (!html.includes('<h1>') || !html.includes('rel="canonical"')) throw new Error('Missing public markup for ' + url)
    await writeFile(page.slug ? 'dist' + page.path : 'dist/index.html', html)
  }
} finally {
  await vite.close()
}

const entries = publicPages.map(({ path }) => '  <url><loc>' + origin + path + '</loc></url>')
await writeFile('dist/sitemap.xml', [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...entries, '</urlset>', ''
].join('\n'))
await writeFile('dist/robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: ' + origin + '/sitemap.xml\n')
