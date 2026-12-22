// Reuse the isolated real-API harness without changing its existing files.
const params = new URLSearchParams(location.search)
const theme = params.get('theme') === 'dark' ? 'dark' : 'light'
localStorage.setItem('themePreference', theme)
document.documentElement.dataset.theme = theme
await import('../ui-live/main.jsx')
if (params.has('a11y')) await import('./accessibility.js')
