// Delay local fixture progress saves to exercise overlapping navigation clicks.
const upstream = window.fetch.bind(window)
let requests = 0
const output = document.createElement('output')
output.id = 'qa-navigation-requests'
output.style.cssText = 'position:fixed;bottom:0;right:0;background:white;color:black;padding:8px;z-index:5000'
output.textContent = 'Progress saves: 0'
document.body.append(output)
window.fetch = async (input, options) => {
  const url = new URL(typeof input === 'string' ? input : input.url, location.href)
  if (url.origin === 'http://mock.api' && url.pathname.endsWith('/save-progress')) {
    output.textContent = 'Progress saves: ' + ++requests
    await new Promise(resolve => setTimeout(resolve, 1500))
  }
  return upstream(input, options)
}
