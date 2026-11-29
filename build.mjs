import { readFile, writeFile, mkdir, readdir, cp } from 'node:fs/promises';
import { extname } from 'node:path';
import { build } from 'esbuild';

await build({ entryPoints: ['components/photo-gallery.jsx'], bundle: true, minify: true, format: 'iife', jsx: 'automatic', outfile: 'dist/photo-stack.js', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'inline' });
await build({ entryPoints: ['components/weather.js'], bundle: true, minify: true, format: 'iife', outfile: 'dist/weather.js', legalComments: 'inline' });

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8' };
const assets = {};
async function collect(directory, prefix = '') {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    if (item.name === 'server' || item.name.startsWith('.')) continue;
    const path = `${directory}/${item.name}`;
    const url = `${prefix}/${item.name}`;
    if (item.isDirectory()) await collect(path, url);
    else assets[url] = { type: types[extname(path)] || 'application/octet-stream', data: (await readFile(path)).toString('base64') };
  }
}
await collect('dist');
await mkdir('dist/server', { recursive: true });
await mkdir('dist/.openai', { recursive: true });
await writeFile('dist/server/index.js', `const embeddedAssets = ${JSON.stringify(assets)};\n${await readFile('worker/index.js', 'utf8')}`);
await cp('.openai/hosting.json', 'dist/.openai/hosting.json');
await cp('drizzle', 'dist/.openai/drizzle', { recursive: true });
console.log(`Built studio Worker with ${Object.keys(assets).length} assets and D1 migrations`);
