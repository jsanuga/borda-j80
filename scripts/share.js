import { build as bundle } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { root } from './build.js';

const releaseDir = join(root, 'compartir');
const releaseName = 'Borda-J80-v2';
const [template, css, icon, license, result] = await Promise.all([
  readFile(join(root, 'index.html'), 'utf8'),
  readFile(join(root, 'style.css'), 'utf8'),
  readFile(join(root, 'favicon.svg')),
  readFile(join(root, 'node_modules/three/LICENSE'), 'utf8'),
  bundle({
    entryPoints: [join(root, 'src/app.js')],
    write: false,
    bundle: true,
    minify: true,
    format: 'esm',
    legalComments: 'inline',
    target: 'es2022',
  }),
]);
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = template
  .replace('<html lang="es">', '<html lang="es" data-portable>')
  .replaceAll('./favicon.svg', 'data:image/svg+xml;base64,' + icon.toString('base64'))
  .replace(/<link rel="manifest"[^>]*>/, '')
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(/<script type="importmap">[\s\S]*?<\/script>/, () => '<!--\n' + license + '\n-->')
  .replace('<script type="module" src="./src/app.js"></script>', () => '<script type="module">' + script + '</script>');

await mkdir(releaseDir, { recursive: true });
const htmlPath = join(releaseDir, releaseName + '.html');
await writeFile(htmlPath, html);
console.log(htmlPath);

if (process.platform === 'win32') {
  const scratch = await mkdtemp(join(tmpdir(), 'borda-build-'));
  try {
    const payload = join(scratch, 'borda.html.gz');
    await writeFile(payload, gzipSync(html, { level: 9 }));
    const exe = join(releaseDir, releaseName + '.exe');
    const compiler = join(process.env.WINDIR, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe');
    execFileSync(compiler, [
      '/nologo', '/target:winexe', '/platform:anycpu', '/optimize+',
      '/reference:System.Windows.Forms.dll', '/resource:' + payload + ',Borda.html.gz',
      '/out:' + exe, join(root, 'scripts/windows/Borda.cs'),
    ], { stdio: 'inherit' });
    console.log(exe);
  } finally {
    await rm(join(scratch, 'borda.html.gz'), { force: true });
    await rmdir(scratch);
  }
}
