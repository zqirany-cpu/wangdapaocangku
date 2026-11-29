import { readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const assets = {};
for (const name of await readdir('dist/assets')) {
  if (name.endsWith('.jpg')) {
    assets[name.slice(0, -4)] = 'data:image/jpeg;base64,' + (await readFile('dist/assets/' + name)).toString('base64');
  }
}
const css = await readFile('dist/style.css', 'utf8');
const homeCss = await readFile('dist/home.css', 'utf8');
const softCss = await readFile('dist/soft-theme.css', 'utf8');
const toolsCss = await readFile('dist/studio-tools.css', 'utf8');
const weatherCss = await readFile('dist/weather.css', 'utf8');
const weather = await readFile('dist/weather.js', 'utf8');
const home = await readFile('dist/home.js', 'utf8');
const photoStackCss = await readFile('dist/photo-stack.css', 'utf8');
const photoStack = await readFile('dist/photo-stack.js', 'utf8');
const offlineHome = home.replace('        stack = createPhotoStack(', '        items.forEach(item => { item.image = embeddedPhotos[item.image.slice(7, -4)]; });\n        stack = createPhotoStack(');
const tilt = await readFile('dist/assets/vanilla-tilt.min.js', 'utf8');
const motion = await readFile('dist/assets/motion.min.js', 'utf8');
const audioData = 'data:audio/mpeg;base64,' + (await readFile('dist/assets/gymnopedie-1.mp3')).toString('base64');
const app = (await readFile('dist/app.js', 'utf8'))
  .replace('photo.src = `assets/${data.photo}.jpg`;', 'photo.src = embeddedPhotos[data.photo];')
  .replace("src: 'assets/gymnopedie-1.mp3'", 'src: ' + JSON.stringify(audioData));
const html = (await readFile('dist/index.html', 'utf8'))
  .replace('<link rel="stylesheet" href="style.css">', '<style>' + css + '</style>')
  .replace('<link rel="stylesheet" href="home.css">', '<style>' + homeCss + '</style>')
  .replace('<link rel="stylesheet" href="photo-stack.css">', '<style>' + photoStackCss + '</style>')
  .replace('<link rel="stylesheet" href="soft-theme.css">', '<style>' + softCss + '</style>')
  .replace('<link rel="stylesheet" href="studio-tools.css">', '<style>' + toolsCss + '</style>')
  .replace('<link rel="stylesheet" href="weather.css">', '<style>' + weatherCss + '</style>')
  .replace('<script src="assets/vanilla-tilt.min.js" defer></script>', '')
  .replace('<script src="app.js" defer></script>', '')
  .replace('<script src="home.js" defer></script>', '')
  .replace('<script src="weather.js" defer></script>', '')
  .replace('<script src="photo-stack.js" defer></script>', '')
  .replace('<script src="assets/motion.min.js" defer></script>', '')
  .replace('src="assets/ocean.jpg"', 'src="' + assets.ocean + '"')
  .replace('</body>', () => '<script>' + tilt + '</script><script>' + motion + '</script><script>window.STUDIO_OFFLINE = true; const embeddedPhotos = ' + JSON.stringify(assets) + ';\n' + app + '\n' + photoStack + '\n' + offlineHome + '\n' + weather + '</script></body>');
const output = resolve('../../outputs/Day-Miyoshi-工作室样稿.html');
await writeFile(output, html);
console.log(output);
