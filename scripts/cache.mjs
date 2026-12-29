import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => f.parentPath.replace(/^dist/, '.') + '/' + f.name)
  .sort()
if (!files.includes('./audio/mara.mp3')) throw new Error('Missing Mara narration in the game cache')
if (!files.includes('./audio/wild.mp3')) throw new Error('Missing field effects in the game cache')
if (!files.some((name) => name.endsWith('.wasm')))
  throw new Error('Missing Havok physics in the game cache')
const hash = createHash('sha256')
for (const f of files) hash.update(f).update(readFileSync('dist/' + f))
const version = 'northbound-glacier-' + hash.digest('hex').slice(0, 14)
const worker = `
const version=${JSON.stringify(version)}
const files=${JSON.stringify(files)}
self.addEventListener('install',event=>{
 // Revalidate stable asset URLs, including voice tracks, when installing a new version.
 const requests=files.map(file=>new Request(file,{cache:'no-cache'}))
 event.waitUntil(caches.open(version).then(cache=>cache.addAll(requests)))
})
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(names=>Promise.all(names
   .filter(name=>name.startsWith('northbound-glacier-')&&name!==version)
   .map(name=>caches.delete(name)))).then(()=>self.clients.claim()))
})
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url)
 if(event.request.method!=='GET'||url.origin!==self.location.origin)return
 event.respondWith(caches.open(version).then(async cache=>{
  const asset=event.request.mode==='navigate'?'./index.html':event.request
  // This cache contains only the public static build. Module tags may set
  // Origin differently from install requests on servers using Vary: Origin.
  return await cache.match(asset,{ignoreVary:true})||fetch(event.request)
 }))
})
`
writeFileSync('dist/sw.js', worker)
