import { origin, home, publicPages } from './catalog.js'

export function metadata(page) {
  const url = origin + page.path
  const provider = { '@type': 'Organization', name: 'CampusZen Learning Solutions', url: 'https://www.campuszen.in/' }
  return {
    url,
    tags: {
      description: page.description,
      'og:title': page.title,
      'og:description': page.description,
      'og:url': url,
      'og:image': origin + '/campuszen-practice.webp',
      'og:site_name': 'CampusZen Practice',
      'og:type': 'website',
      'twitter:card': 'summary_large_image'
    },
    schema: {
      '@context': 'https://schema.org',
      ...(page === home
        ? { '@type': 'WebSite', name: 'CampusZen Practice', publisher: provider }
        : { '@type': 'Course', name: page.name, provider }),
      description: page.description, url
    }
  }
}

// The SPA can move from a public preview to a private page without a new document.
export function updateMetadata(path) {
  const page = publicPages.find(item => item.path === path)
  document.title = page?.title || (path === '/login' ? 'Sign in | CampusZen' : 'CampusZen')
  document.head.querySelectorAll('[data-zen-seo]').forEach(node => node.remove())
  function add(tag, attributes, text = '') {
    const node = document.createElement(tag)
    node.setAttribute('data-zen-seo', '')
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
    node.textContent = text
    document.head.append(node)
  }
  if (!page) {
    add('meta', { name: 'robots', content: 'noindex' })
    return
  }
  const { url, tags, schema } = metadata(page)
  add('link', { rel: 'canonical', href: url })
  for (const [key, content] of Object.entries(tags)) {
    add('meta', { [key.startsWith('og:') ? 'property' : 'name']: key, content })
  }
  add('script', { type: 'application/ld+json' }, JSON.stringify(schema))
}
