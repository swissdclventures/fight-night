import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')

export async function bundleQueueRoom() {
  const result = await build({
    entryPoints: [join(root, 'shared/queue-room.ts')],
    bundle: true, format: 'esm', platform: 'neutral', write: false, logLevel: 'silent', legalComments: 'none'
  })
  return result.outputFiles[0].text.split(String.fromCharCode(10)).filter(line => !/^\/\/ .+\.ts$/.test(line)).join(String.fromCharCode(10))
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(join(root, 'supabase/functions/fight-night-queue/queue-room.js'), await bundleQueueRoom())
  console.log('queue-room.js written')
}
