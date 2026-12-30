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
await import('./base.mjs')
await import('./patch.mjs')
