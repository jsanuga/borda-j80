import { mkdir, cp, readFile, writeFile, readdir, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { resolve, join, relative } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url)),
  out = join(root, 'dist');
function chunk(name, data) {
  const type = Buffer.from(name),
    block = Buffer.concat([type, data]);
  let crc = -1;
  for (const byte of block) {
    crc ^= byte;
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const header = Buffer.alloc(4),
    tail = Buffer.alloc(4);
  header.writeUInt32BE(data.length);
  tail.writeUInt32BE((crc ^ -1) >>> 0);
  return Buffer.concat([header, block, tail]);
}
function appIcon(size) {
  const pixels = Buffer.alloc((1 + size * 3) * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (const dy of [0.25, 0.75])
        for (const dx of [0.25, 0.75]) {
          const u = (x + dx) / size,
            v = (y + dy) / size;
          if (
            (v > 0.16 && v < 0.66 && u < 0.55 && u > 0.55 - (v - 0.16) * 0.72) ||
            (v > 0.31 && v < 0.66 && u > 0.59 && u < 0.59 + (v - 0.31) * 0.53) ||
            (v > 0.71 && v < 0.79 && u > 0.17 + (v - 0.71) * 0.85 && u < 0.81 - (v - 0.71) * 0.85)
          )
            sum++;
        }
      const i = y * (size * 3 + 1) + 1 + x * 3;
      [11, 40, 49].forEach((v, c) => (pixels[i + c] = v + (([198, 242, 114][c] - v) * sum) / 4));
    }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
async function files(dir) {
  const all = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) all.push(...(await files(p)));
    else all.push(p);
  }
  return all;
}
export async function build() {
  await mkdir(out, { recursive: true });
  for (const name of ['src', 'index.html', 'style.css', 'manifest.webmanifest', 'favicon.svg'])
    await cp(join(root, name), join(out, name), { recursive: true });
  const modules = new Set(await readdir(join(root, 'src')));
  for (const file of await readdir(join(out, 'src'), { withFileTypes: true })) {
    if (file.isFile() && file.name.endsWith('.js') && !modules.has(file.name))
      await unlink(join(out, 'src', file.name));
  }
  await mkdir(join(out, 'vendor'), { recursive: true });
  for (const file of ['three.module.min.js', 'three.core.min.js'])
    await cp(join(root, 'node_modules/three/build', file), join(out, 'vendor', file));
  for (const file of ['controls/OrbitControls.js', 'utils/BufferGeometryUtils.js'])
    await cp(join(root, 'node_modules/three/examples/jsm', file), join(out, 'vendor', file));
  await cp(join(root, 'node_modules/three/LICENSE'), join(out, 'vendor/LICENSE'));
  for (const size of [192, 512]) await writeFile(join(out, 'icon-' + size + '.png'), appIcon(size));
  const assets = (await files(out)).filter((p) => p !== join(out, 'sw.js')).sort();
  const hash = createHash('sha256');
  for (const p of assets) {
    hash.update(relative(out, p));
    hash.update(await readFile(p));
  }
  const version = 'borda-' + hash.digest('hex').slice(0, 16);
  const urls = assets.map((p) => './' + relative(out, p).split('\\').join('/'));
  const worker = [
    'const cacheName=' + JSON.stringify(version) + ';',
    'const assets=' + JSON.stringify(urls) + ';',
    'self.addEventListener("install",e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(assets)).then(()=>self.skipWaiting())));',
    'self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("borda-") && k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));',
    'self.addEventListener("fetch",e=>{if(e.request.method!=="GET" || new URL(e.request.url).origin!==location.origin)return;e.respondWith(caches.open(cacheName).then(async c=>(await c.match(e.request.mode==="navigate"?"./index.html":e.request))||fetch(e.request)));});',
  ].join('\n');
  await writeFile(join(out, 'sw.js'), worker);
  return version;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  console.log('Borda compilada · ' + (await build()));
