const album = document.getElementById('album');
const cover = document.getElementById('cover');
const extract = document.getElementById('extract');
const label = document.getElementById('action-label');
const note = document.getElementById('demo-note');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

function toggleRecord() {
  const isOpen = album.classList.toggle('extracted');
  cover.setAttribute('aria-pressed', String(isOpen));
  extract.setAttribute('aria-pressed', String(isOpen));
  cover.setAttribute('aria-label', `${isOpen ? '收回' : '抽出'} Blue Hour 黑胶唱片`);
  label.textContent = isOpen ? '收回唱片' : '抽出唱片';
  note.textContent = isOpen ? '黑胶旋转动效演示 · 暂未载入音乐' : '点击专辑，看看黑胶的样子 · 暂未载入音乐';
}

function configureTilt() {
  if (album.vanillaTilt) album.vanillaTilt.destroy();
  if (!reducedMotion.matches && finePointer.matches) {
    VanillaTilt.init(album, { max: 6, perspective: 1400, speed: 350, scale: 1, glare: false, gyroscope: false });
  }
}

cover.addEventListener('click', toggleRecord);
extract.addEventListener('click', toggleRecord);
reducedMotion.addEventListener('change', configureTilt);
finePointer.addEventListener('change', configureTilt);
configureTilt();
