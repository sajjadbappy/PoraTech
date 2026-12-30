import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { get } from '@vercel/blob'

const digest = 'f2483bddaff0eee96be22bdd3bfca7bbeecdd90c28149e56dab9b20cb1928f6d'
const blob = await get('build-inputs/' + digest + '.bin', { access: 'private', useCache: false })
if (!blob?.stream) throw Error('Private build inputs are unavailable')
const bytes = Buffer.from(await new Response(blob.stream).arrayBuffer())
if (createHash('sha256').update(bytes).digest('hex') !== digest) throw Error('Unexpected build inputs')

let offset = bytes.indexOf(10) + 1
const { sizes, client, visual } = JSON.parse(bytes.subarray(0, offset - 1))
if (sizes.length !== 24 || !client || !Object.keys(visual).length) throw Error('Missing build inputs')
for (const [i, size] of sizes.entries()) {
  const name = i === 23 ? 'sources-v1.bin' : 'pack-' + String(i).padStart(3, '0')
  fs.writeFileSync(name, bytes.subarray(offset, offset + size))
  offset += size
}
if (offset !== bytes.length) throw Error('Archive size mismatch')

// These substitutions run only in the ephemeral Vercel build workspace.
function inject(file, marker, value) {
  const source = fs.readFileSync(file, 'utf8')
  if (!source.includes(marker)) throw Error('Missing placeholder in ' + file)
  fs.writeFileSync(file, source.replaceAll(marker, () => value))
}
for (const file of ['library.mjs', 'connect.html', 'native.js']) {
  inject(file, 'YOUR_CLIENT_ID.apps.googleusercontent.com', client)
}
inject('engine.mjs', 'var EXTRA_VISUALS = {};', 'var EXTRA_VISUALS = ' + JSON.stringify(visual) + ';')
// Resolve public guide links from the configured GRE root without committing Drive links.
function fileTag(s){
 let a=17,b=31
 for(let i=0;i<s.length;i++){a=(Math.imul(a,31)+s.charCodeAt(i))>>>0;b=(Math.imul(b,131)+s.charCodeAt(i))>>>0}
 return a.toString(36)+'-'+b.toString(36)
}

const hashes=["132de2eaf00e9eb33b2dac8b82260f3b4595e16883f1726e73f8d5f763afaf51","0b223c2b9d16ae1adb2fff22d775ca3fcdbb6abe921f328dd06b0a3f42354e4d","aab9e54dac0deec9e9de8cce70356c1396f18297315868285432f2086c3e662d","c5153f7290735dd4e56f615988d826549b17b48a1d7a43bdddc9a871de038932","566f817f77fa7f5417dd15d48bcfe23d0204e1c2ec0fb518e8c0c99d70bcd541"]
async function listing(id){
 if(!/^[\w-]{10,150}$/.test(id||''))return []
 const res=await fetch('https://drive.google.com/embeddedfolderview?id='+id,{signal:AbortSignal.timeout(12000)})
 if(!res.ok)return []
 const page=await res.text()
 return [...new Set(Array.from(page.matchAll(/(?:entry-|\/folders\/|\/file\/d\/)([\w-]{10,150})/g),m=>m[1]))]
}
let links=hashes.map(()=>null)
try{
 const root=process.env.PORA_ROOTS?.split(',')[2]
 const folder=(await listing(root)).find(id=>fileTag(id)==='4wc96s-e8pxmy')
 const ids=await listing(folder)
 links=hashes.map(hash=>ids.find(id=>createHash('sha256').update(id).digest('hex')===hash)||null)
 console.log('Resolved ETS guides',!!root,!!folder,links.filter(Boolean).length)
}catch{console.warn('Drive folder temporarily unavailable')}
inject('native.js','/* ETS_LINKS */[]',JSON.stringify(links))

await import('./base.mjs')
await import('./patch.mjs')
