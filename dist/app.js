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
let position = selected;
let velocity = 0;
let targetSpeed = 0;
let motionFrame = null;
let lastTime = 0;
let settling = null;
let albumSize;
let pointerPick = null;
let selectionHold = null;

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
  photo.draggable = false;
  cover.addEventListener('click', event => {
    if (event.detail !== 0) return;
    if (selected === index) toggleRecord();
    else selectAlbum(index);
  });
  shelf.append(slot);
  return slot;
});

const covers = slots.map(slot => slot.querySelector('.cover'));
const records = slots.map(slot => slot.querySelector('.album'));

function layoutAlbums() {
  const size = albumSize;
  slots.forEach((slot, index) => {
    const relative = index - position;
    const distance = Math.abs(relative);
    const side = Math.sign(relative);
    const folded = Math.min(distance, 1);
    const open = 1 - folded * folded * (3 - 2 * folded);
    const scale = 1 / (1 + Math.pow(distance * 0.17, 1.3));
    const spread = distance < 1
      ? 0.22 * distance + 0.62 * (distance + Math.sin(Math.PI * distance) / Math.PI)
      : 0.84 + 0.22 * (1 - Math.exp(-0.18 * (distance - 1))) / 0.18;
    const screenX = side * size * spread;
    const screenY = size * 0.32 * (1 - scale);
    const z = 1400 * (1 - 1 / scale);
    const angle = -side * Math.min(75, 64 + distance * 1.8) * (1 - open) - 9 * open;
    slot.style.transform = `translate3d(${screenX / scale}px,${screenY / scale}px,${z}px) rotateY(${angle}deg)`;
    slot.style.zIndex = String(Math.round(1000 - distance * 10));
    slot.style.setProperty('--peek', `${-angle * 0.2}deg`);
    slot.style.setProperty('--record-peek', `${9 + 13 * open}%`);
  });
}

function updateCovers() {
  slots.forEach((slot, index) => {
    slot.classList.toggle('is-active', index === selected);
    covers[index].setAttribute('aria-pressed', String(index === selected));
    covers[index].setAttribute('aria-label', index === selected
      ? `${isExtracted ? '收回' : '抽出'} ${albums[index].title} 黑胶唱片`
      : `选择 ${albums[index].title} / ${albums[index].cn}`);
  });
}

function updateRecord() {
  records.forEach((album, index) => album.classList.toggle('extracted', index === selected && isExtracted));
  extract.setAttribute('aria-pressed', String(isExtracted));
  label.textContent = isExtracted ? '收回唱片' : '抽出唱片';
  note.textContent = isExtracted ? '黑胶旋转动效演示 · 暂未载入音乐'
    : finePointer.matches && !reducedMotion.matches ? '鼠标越靠两侧，滑动越快 · 回到中央轻柔停靠 · 暂未载入音乐' : '点击两侧专辑切换 · 点击中央专辑抽出黑胶 · 暂未载入音乐';
  updateCovers();
}

function configureTilt() {
  records.forEach((album, index) => {
    if (album.vanillaTilt) album.vanillaTilt.destroy();
    if (index === selected && motionFrame === null && pointerPick === null && !reducedMotion.matches && finePointer.matches) {
      VanillaTilt.init(album, { max: 5, perspective: 1400, speed: 180, scale: 1, glare: false, gyroscope: false });
      const tilt = album.vanillaTilt;
      // A mouse-leave reset may still be queued after this instance is destroyed.
      tilt.resetBind = () => { if (album.vanillaTilt === tilt) tilt.reset(); };
    }
  });
}

function updateSelection(index) {
  if (index === selected) return;
  selected = index;
  isExtracted = false;
  title.textContent = albums[index].title;
  chineseTitle.textContent = albums[index].cn;
  previous.disabled = selected === 0;
  next.disabled = selected === albums.length - 1;
  updateRecord();
}

function selectAlbum(index) {
  if (index < 0 || index >= albums.length) return;
  velocity = 0;
  settleAt(index);
}

function toggleRecord() {
  velocity = 0;
  settleAt(selected);
  isExtracted = !isExtracted;
  updateRecord();
  layoutAlbums();
}

function startMotion() {
  if (motionFrame !== null) return;
  lastTime = 0;
  shelf.classList.add('is-moving');
  motionFrame = requestAnimationFrame(animateShelf);
  configureTilt();
}

function settleAt(index) {
  targetSpeed = 0;
  if (reducedMotion.matches || Math.abs(index - position) < 0.0001) {
    finishMotion(index);
  } else {
    settling = { from: position, to: index, velocity, start: null };
    startMotion();
  }
}

function stopHoverScroll() {
  if (targetSpeed === 0) return;
  const destination = Math.max(0, Math.min(albums.length - 1, Math.round(position + velocity * 0.06)));
  settleAt(destination);
}

function finishMotion(index = Math.round(position)) {
  cancelAnimationFrame(motionFrame);
  motionFrame = null;
  targetSpeed = 0;
  velocity = 0;
  settling = null;
  position = index;
  shelf.classList.remove('is-moving');
  updateSelection(index);
  layoutAlbums();
  configureTilt();
}

function animateShelf(time) {
  const dt = lastTime === 0 ? 0 : Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;
  if (targetSpeed !== 0) {
    velocity += (targetSpeed - velocity) * (1 - Math.exp(-dt / 0.035));
    position = Math.max(0, Math.min(albums.length - 1, position + velocity * dt));
    if (position === 0 || position === albums.length - 1) {
      if ((position === 0 && targetSpeed < 0) || (position === albums.length - 1 && targetSpeed > 0)) targetSpeed = 0;
      velocity = 0;
    }
  } else if (settling) {
    if (settling.start === null) settling.start = time;
    const t = Math.min(1, (time - settling.start) / 180);
    const t2 = t * t;
    const t3 = t2 * t;
    position = Math.max(0, Math.min(albums.length - 1,
      (2 * t3 - 3 * t2 + 1) * settling.from + (t3 - 2 * t2 + t) * settling.velocity * 0.18 + (-2 * t3 + 3 * t2) * settling.to));
    velocity = ((6 * t2 - 6 * t) * settling.from + (3 * t2 - 4 * t + 1) * settling.velocity * 0.18 + (-6 * t2 + 6 * t) * settling.to) / 0.18;
    if (t === 1) {
      position = settling.to;
      velocity = 0;
      settling = null;
    }
  }
  updateSelection(Math.round(position));
  layoutAlbums();
  if (targetSpeed !== 0 || settling) {
    motionFrame = requestAnimationFrame(animateShelf);
  } else {
    motionFrame = null;
    shelf.classList.remove('is-moving');
    configureTilt();
  }
}

function trackHover(event) {
  if (pointerPick !== null) {
    if (event.pointerId === pointerPick.id && Math.hypot(event.clientX - pointerPick.x, event.clientY - pointerPick.y) > 10) pointerPick.moved = true;
    return;
  }
  if (selectionHold !== null) {
    if (event.type !== 'pointermove' || motionFrame !== null || Math.hypot(event.clientX - selectionHold.x, event.clientY - selectionHold.y) < 24) return;
    selectionHold = null;
  }
  if (event.pointerType !== 'mouse' || event.buttons !== 0 || !finePointer.matches || reducedMotion.matches) {
    stopHoverScroll();
    return;
  }
  const bounds = shelf.getBoundingClientRect();
  const size = albumSize;
  const x = event.clientX - bounds.left - bounds.width / 2;
  const y = event.clientY - bounds.top - bounds.height / 2;
  if (Math.abs(y) > size * 0.6 || Math.abs(x) <= size * 0.5) {
    stopHoverScroll();
    return;
  }
  const strength = Math.min(1, (Math.abs(x) - size * 0.5) / (bounds.width / 2 - size * 0.5));
  const direction = Math.sign(x);
  if ((position === 0 && direction < 0) || (position === albums.length - 1 && direction > 0)) return;
  targetSpeed = direction * (3 * strength + 4.5 * strength * strength);
  settling = null;
  if (isExtracted) { isExtracted = false; updateRecord(); }
  startMotion();
}

function beginPick(event) {
  if (!event.isPrimary || event.button !== 0 || pointerPick !== null) return;
  const slot = event.target.closest('.album-slot');
  if (slot === null) { stopHoverScroll(); return; }
  const index = slots.indexOf(slot);
  pointerPick = {
    id: event.pointerId, index, x: event.clientX, y: event.clientY, moved: false,
    openRecord: index === selected && motionFrame === null && Math.abs(position - index) < 0.001
  };
  cancelAnimationFrame(motionFrame);
  motionFrame = null;
  targetSpeed = 0;
  velocity = 0;
  settling = null;
  selectionHold = null;
  shelf.classList.add('is-picking');
  shelf.classList.remove('is-moving');
  configureTilt();
  covers[index].setPointerCapture(event.pointerId);
  if (event.pointerType === 'mouse') event.preventDefault();
}

function releasePick(event) {
  if (pointerPick === null) { trackHover(event); return; }
  if (event.pointerId !== pointerPick.id) return;
  const pick = pointerPick;
  pointerPick = null;
  shelf.classList.remove('is-picking');
  if (covers[pick.index].hasPointerCapture(pick.id)) covers[pick.index].releasePointerCapture(pick.id);
  if (pick.moved || Math.hypot(event.clientX - pick.x, event.clientY - pick.y) > 10) {
    settleAt(Math.round(position));
    return;
  }
  selectionHold = { x: event.clientX, y: event.clientY };
  if (pick.openRecord) toggleRecord();
  else selectAlbum(pick.index);
}

function cancelPick(event) {
  if (pointerPick === null || (event !== undefined && event.pointerId !== pointerPick.id)) return;
  const pick = pointerPick;
  pointerPick = null;
  shelf.classList.remove('is-picking');
  if (covers[pick.index].hasPointerCapture(pick.id)) covers[pick.index].releasePointerCapture(pick.id);
  settleAt(Math.round(position));
}

shelf.addEventListener('pointerenter', trackHover);
shelf.addEventListener('pointermove', trackHover);
shelf.addEventListener('pointerup', releasePick);
shelf.addEventListener('pointercancel', cancelPick);
shelf.addEventListener('lostpointercapture', cancelPick);
shelf.addEventListener('pointerleave', () => { selectionHold = null; if (pointerPick === null) stopHoverScroll(); });
shelf.addEventListener('pointerdown', beginPick);
window.addEventListener('blur', () => { cancelPick(); finishMotion(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelPick(); finishMotion(); } });
extract.addEventListener('click', toggleRecord);
previous.addEventListener('click', () => selectAlbum(selected - 1));
next.addEventListener('click', () => selectAlbum(selected + 1));
document.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    selectAlbum(selected + (event.key === 'ArrowRight' ? 1 : -1));
  }
});
window.addEventListener('resize', () => { cancelPick(); albumSize = slots[0].offsetWidth; finishMotion(); });
reducedMotion.addEventListener('change', () => { cancelPick(); finishMotion(); updateRecord(); });
finePointer.addEventListener('change', () => { cancelPick(); finishMotion(); updateRecord(); });
albumSize = slots[0].offsetWidth;
layoutAlbums();
updateRecord();
configureTilt();
