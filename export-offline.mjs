import { readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const assets = {};
for (const name of await readdir('dist/assets')) {
  if (name.endsWith('.jpg')) {
    assets[name.slice(0, -4)] = 'data:image/jpeg;base64,' + (await readFile('dist/assets/' + name)).toString('base64');
  }
}
const css = await readFile('dist/style.css', 'utf8');
const tilt = await readFile('dist/assets/vanilla-tilt.min.js', 'utf8');
const audioData = 'data:audio/mpeg;base64,' + (await readFile('dist/assets/gymnopedie-1.mp3')).toString('base64');
const app = (await readFile('dist/app.js', 'utf8'))
  .replace('photo.src = `assets/${data.photo}.jpg`;', 'photo.src = embeddedPhotos[data.photo];')
  .replace("src: 'assets/gymnopedie-1.mp3'", 'src: ' + JSON.stringify(audioData));
const html = (await readFile('dist/index.html', 'utf8'))
  .replace('<link rel="stylesheet" href="style.css">', '<style>' + css + '</style>')
  .replace('<script src="assets/vanilla-tilt.min.js" defer></script>', '')
  .replace('<script src="app.js" defer></script>', '')
  .replace('src="assets/ocean.jpg"', 'src="' + assets.ocean + '"')
  .replace('</body>', '<script>' + tilt + '</script><script>const embeddedPhotos = ' + JSON.stringify(assets) + ';\n' + app + '</script></body>');
const output = resolve('../../outputs/黑胶专辑墙样稿.html');
await writeFile(output, html);
console.log(output);
