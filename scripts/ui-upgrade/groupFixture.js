// Failure/retry UI fixture: no real records are modified.
const upstream = window.fetch.bind(window)
let creates = 0, memberships = 0
const output = document.createElement('output')
output.id = 'qa-group-requests'
output.style.cssText = 'position:fixed;bottom:0;right:0;background:white;color:black;padding:8px;z-index:5000'
const paint = () => { output.textContent = JSON.stringify({creates,memberships}) }
paint(); document.body.append(output)
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: {'Content-Type':'application/json'} })
window.fetch = async (input, options = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url, location.href)
  if (url.origin === 'http://mock.api') {
    if (url.pathname === '/api/groups' && options.method === 'POST') {creates++; paint(); return json({group:{id:777}})}
    if (url.pathname === '/api/groups/777/members') {memberships++; paint(); return memberships === 1 ? json({error:'Synthetic membership failure'},503) : json({success:true})}
  }
  return upstream(input, options)
}
