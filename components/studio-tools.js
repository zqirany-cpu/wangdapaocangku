import { BookOpen01Icon, Tv01Icon, MusicNote01Icon, InstagramIcon, YoutubeIcon, TiktokIcon, Mail01Icon, Link01Icon, FavouriteIcon, DragDropIcon } from '@hugeicons/core-free-icons';

const icons = { link: Link01Icon, book: BookOpen01Icon, video: Tv01Icon, music: MusicNote01Icon, instagram: InstagramIcon, youtube: YoutubeIcon, tiktok: TiktokIcon, mail: Mail01Icon, heart: FavouriteIcon, drag: DragDropIcon };
window.studioIconChoices = [['link', '链接'], ['book', '笔记'], ['video', '视频'], ['music', '音乐'], ['instagram', 'Instagram'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['mail', '邮箱'], ['heart', '喜欢']];
window.studioIcon = function (name) {
  if (!(name in icons)) throw new Error('未知的平台图标');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attributes] of icons[name]) {
    const node = document.createElementNS(svg.namespaceURI, tag);
    for (const [key, value] of Object.entries(attributes)) if (key !== 'key') node.setAttribute(key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`), String(value));
    svg.append(node);
  }
  return svg;
};
window.noteColors = { paper: '#fffdf9', blue: '#edf2ff', rose: '#fceef4' };
window.paintNote = function (node, note) {
  const color = note.background === null ? window.noteColors[note.tone] : note.background;
  const rgb = [1, 3, 5].map(start => parseInt(color.slice(start, start + 2), 16));
  node.style.setProperty('--note-bg', color);
  node.style.setProperty('--note-ink', rgb[0] * .299 + rgb[1] * .587 + rgb[2] * .114 > 150 ? '#51566e' : '#fff');
  node.style.setProperty('--tilt', `${note.rotation}deg`);
  node.dataset.pattern = note.pattern; node.dataset.shape = note.shape;
};
window.notePosition = (note, index) => note.x === null ? { x: .06 + (index % 4) * .28, y: .08 + (Math.floor(index / 4) % 3) * .31 } : { x: note.x, y: note.y };

window.mountNoteBoard = function (grid, notes, editable, { onRead, onSave, onError }) {
  const disposers = [], placements = [];
  grid.replaceChildren();
  notes.forEach((note, index) => {
    const wrapper = document.createElement('article'); wrapper.className = 'board-note'; wrapper.dataset.noteId = note.id === null ? 'sample' : note.id;
    const read = document.createElement('button'); read.type = 'button'; read.className = 'sticky-note';
    read.setAttribute('aria-label', `阅读便签：${note.title}`); window.paintNote(read, note);
    const title = document.createElement('strong'); title.textContent = note.title;
    const hint = document.createElement('small'); hint.textContent = note.id === null ? '示例便签' : '点击阅读';
    read.append(title, hint); read.addEventListener('click', () => onRead(note)); wrapper.append(read); grid.append(wrapper);
    const automaticIndex = notes.slice(0, index).filter(item => item.x === null).length;
    let position = window.notePosition(note, automaticIndex), saved = { ...position }, drag = null, timer;
    const room = () => ({ x: Math.max(0, grid.clientWidth - wrapper.offsetWidth - 24), y: Math.max(0, grid.clientHeight - wrapper.offsetHeight - 24) });
    const place = () => { const area = room(); wrapper.style.transform = `translate3d(${12 + position.x * area.x}px, ${12 + position.y * area.y}px, 0)`; };
    placements.push(place); place();
    if (!editable || note.id === null) return;
    const handle = document.createElement('button'); handle.type = 'button'; handle.className = 'note-drag-handle';
    handle.setAttribute('aria-label', `移动便签：${note.title}`); handle.title = '拖动调整位置，也可使用方向键'; handle.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown');
    handle.append(window.studioIcon('drag')); wrapper.append(handle);
    async function save() {
      handle.disabled = true;
      try { await onSave(note, position); saved = { ...position }; }
      catch (error) { position = { ...saved }; place(); onError(error); }
      finally { handle.disabled = false; }
    }
    function cancel() { if (drag === null) return; drag = null; position = { ...saved }; wrapper.classList.remove('is-dragging'); place(); }
    handle.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || handle.disabled) return;
      event.preventDefault(); clearTimeout(timer);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: { ...position } };
      handle.setPointerCapture(event.pointerId); wrapper.classList.add('is-dragging');
    });
    handle.addEventListener('pointermove', event => {
      if (drag === null || drag.id !== event.pointerId) return;
      const area = room();
      position = { x: area.x === 0 ? 0 : Math.max(0, Math.min(1, drag.from.x + (event.clientX - drag.x) / area.x)), y: area.y === 0 ? 0 : Math.max(0, Math.min(1, drag.from.y + (event.clientY - drag.y) / area.y)) };
      place();
    });
    handle.addEventListener('pointerup', event => {
      if (drag === null || drag.id !== event.pointerId) return;
      drag = null; wrapper.classList.remove('is-dragging'); handle.releasePointerCapture(event.pointerId);
      if (position.x !== saved.x || position.y !== saved.y) void save();
    });
    handle.addEventListener('pointercancel', cancel); handle.addEventListener('lostpointercapture', cancel);
    handle.addEventListener('keydown', event => {
      const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!direction) return;
      event.preventDefault(); clearTimeout(timer);
      const step = event.shiftKey ? .1 : .02;
      position = { x: Math.max(0, Math.min(1, position.x + direction[0] * step)), y: Math.max(0, Math.min(1, position.y + direction[1] * step)) };
      place(); timer = setTimeout(() => void save(), 200);
    });
    disposers.push(() => clearTimeout(timer));
  });
  const observer = new ResizeObserver(() => placements.forEach(place => place())); observer.observe(grid);
  return { destroy() { observer.disconnect(); disposers.forEach(dispose => dispose()); } };
};
