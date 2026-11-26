const albums = [
  { title: 'Slow Morning', cn: '慢慢醒来', photo: 'morning', color: '#736843' },
  { title: 'Pink Noise', cn: '粉色回声', photo: 'flowers', color: '#744c67' },
  { title: 'Paper Moon', cn: '纸月亮', photo: 'mountain', color: '#414f6c' },
  { title: 'Still Water', cn: '静水之间', photo: 'lake', color: '#415e61' },
  { title: 'After Rain', cn: '雨后森林', photo: 'forest', color: '#334d3b' },
  { title: 'Soft Light', cn: '柔光来信', photo: 'morning', color: '#986b50' },
  { title: 'Blue Hour', cn: '蓝色时分', photo: 'ocean', color: '#244969' },
  { title: 'Moon River', cn: '月亮与海', photo: 'sea', color: '#356682' },
  { title: 'Wild Bloom', cn: '花开无声', photo: 'flowers', color: '#915668' },
  { title: 'Golden Days', cn: '金色日子', photo: 'mountain', color: '#8a6842' },
  { title: 'Night Letters', cn: '写给深夜', photo: 'night', color: '#393654' },
  { title: 'Day Dream', cn: '白日梦游', photo: 'lake', color: '#526c7c' },
  { title: 'Ocean Eyes', cn: '海的眼睛', photo: 'sea', color: '#2b626e' }
];

const shelf = document.getElementById('shelf');
const template = document.getElementById('album-template');
const extract = document.getElementById('extract');
const previous = document.getElementById('previous');
const next = document.getElementById('next');
const label = document.getElementById('action-label');
const note = document.getElementById('demo-note');
const title = document.getElementById('album-title');
const chineseTitle = document.getElementById('album-cn');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
let selected = 6;
let isExtracted = false;
let hoverDirection = 0;
let hoverTimer = null;

const slots = albums.map((data, index) => {
  const slot = template.content.firstElementChild.cloneNode(true);
  const cover = slot.querySelector('.cover');
  const words = data.title.split(' ');
  const emphasis = document.createElement('em');
  emphasis.textContent = words.slice(1).join(' ');
  slot.querySelector('.cover-title').append(words[0], document.createElement('br'), emphasis);
  slot.querySelector('.cover-cn').textContent = data.cn;
  slot.querySelector('.record-label strong').textContent = data.title.toUpperCase();
  slot.querySelector('.spine span').textContent = `${data.title.toUpperCase()} / ${data.cn}`;
  slot.style.setProperty('--album-color', data.color);
  const photo = slot.querySelector('.cover-photo');
  photo.src = `assets/${data.photo}.jpg`;
  photo.alt = `${data.cn}示意专辑封面`;
  cover.addEventListener('click', () => {
    if (selected === index) toggleRecord();
    else selectAlbum(index);
  });
  shelf.append(slot);
  return slot;
});

function layoutAlbums() {
  const size = slots[0].offsetWidth;
  slots.forEach((slot, index) => {
    const relative = index - selected;
    const distance = Math.abs(relative);
    const side = Math.sign(relative);
    const scale = 1 / (1 + Math.pow(distance * 0.17, 1.3));
    const screenX = distance === 0 ? 0 : side * size * (0.84 + 0.22 * (1 - Math.pow(0.84, distance - 1)) / 0.16);
    const screenY = size * 0.32 * (1 - scale);
    const z = 1400 * (1 - 1 / scale);
    const angle = distance === 0 ? -9 : -side * Math.min(75, 64 + distance * 1.8);
    slot.style.transform = `translate3d(${screenX / scale}px,${screenY / scale}px,${z}px) rotateY(${angle}deg)`;
    slot.style.zIndex = String(100 - distance);
    slot.style.setProperty('--peek', `${-angle * 0.2}deg`);
    slot.classList.toggle('is-active', distance === 0);
    slot.querySelector('.cover').setAttribute('aria-pressed', String(distance === 0));
    slot.querySelector('.cover').setAttribute('aria-label', distance === 0
      ? `${isExtracted ? '收回' : '抽出'} ${albums[index].title} 黑胶唱片`
      : `选择 ${albums[index].title} / ${albums[index].cn}`);
  });
}

function updateRecord() {
  slots.forEach((slot, index) => slot.querySelector('.album').classList.toggle('extracted', index === selected && isExtracted));
  extract.setAttribute('aria-pressed', String(isExtracted));
  label.textContent = isExtracted ? '收回唱片' : '抽出唱片';
  note.textContent = isExtracted ? '黑胶旋转动效演示 · 暂未载入音乐'
    : finePointer.matches && !reducedMotion.matches ? '鼠标停在左右两侧滑动 · 移回中央停止 · 暂未载入音乐' : '点击两侧专辑切换 · 点击中央专辑抽出黑胶 · 暂未载入音乐';
}

function configureTilt() {
  slots.forEach((slot, index) => {
    const album = slot.querySelector('.album');
    if (album.vanillaTilt) album.vanillaTilt.destroy();
    if (index === selected && !reducedMotion.matches && finePointer.matches) {
      VanillaTilt.init(album, { max: 5, perspective: 1400, speed: 180, scale: 1, glare: false, gyroscope: false });
    }
  });
}

function selectAlbum(index) {
  if (index < 0 || index >= albums.length || index === selected) return;
  selected = index;
  isExtracted = false;
  title.textContent = albums[index].title;
  chineseTitle.textContent = albums[index].cn;
  if (!reducedMotion.matches) {
    document.querySelector('.selection-text').animate([
      { opacity: 0, transform: 'translateY(8px)' },
      { opacity: 1, transform: 'translateY(0)' }
    ], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  previous.disabled = selected === 0;
  next.disabled = selected === albums.length - 1;
  updateRecord();
  layoutAlbums();
  configureTilt();
}

function toggleRecord() {
  stopHoverScroll();
  isExtracted = !isExtracted;
  updateRecord();
  layoutAlbums();
}

function stopHoverScroll() {
  clearTimeout(hoverTimer);
  hoverTimer = null;
  hoverDirection = 0;
}

function advanceOnHover() {
  const target = selected + hoverDirection;
  if (target < 0 || target >= albums.length) {
    stopHoverScroll();
    return;
  }
  selectAlbum(target);
  hoverTimer = setTimeout(advanceOnHover, 520);
}

function trackHover(event) {
  if (event.pointerType !== 'mouse' || event.buttons !== 0 || !finePointer.matches || reducedMotion.matches) {
    stopHoverScroll();
    return;
  }
  const bounds = shelf.getBoundingClientRect();
  const size = slots[0].offsetWidth;
  const x = event.clientX - bounds.left - bounds.width / 2;
  const y = event.clientY - bounds.top - bounds.height / 2;
  const direction = Math.abs(y) <= size * 0.6 && Math.abs(x) > size * 0.6 ? Math.sign(x) : 0;
  if (direction === hoverDirection) return;
  stopHoverScroll();
  if (direction === 0 || selected + direction < 0 || selected + direction >= albums.length) return;
  hoverDirection = direction;
  hoverTimer = setTimeout(advanceOnHover, 160);
}

shelf.addEventListener('pointerenter', trackHover);
shelf.addEventListener('pointermove', trackHover);
shelf.addEventListener('pointerup', trackHover);
shelf.addEventListener('pointerleave', stopHoverScroll);
shelf.addEventListener('pointerdown', stopHoverScroll);
window.addEventListener('blur', stopHoverScroll);
document.addEventListener('visibilitychange', () => { if (document.hidden) stopHoverScroll(); });
extract.addEventListener('click', toggleRecord);
previous.addEventListener('click', () => selectAlbum(selected - 1));
next.addEventListener('click', () => selectAlbum(selected + 1));
document.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    selectAlbum(selected + (event.key === 'ArrowRight' ? 1 : -1));
  }
});
window.addEventListener('resize', () => { stopHoverScroll(); layoutAlbums(); });
reducedMotion.addEventListener('change', () => { stopHoverScroll(); configureTilt(); updateRecord(); });
finePointer.addEventListener('change', () => { stopHoverScroll(); configureTilt(); updateRecord(); });
layoutAlbums();
updateRecord();
configureTilt();
