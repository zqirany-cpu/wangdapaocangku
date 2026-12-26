const homeScreen = document.getElementById('studio-home');
const musicScreen = document.getElementById('music-screen');
const studioDialog = document.getElementById('studio-dialog');
const dialogContent = document.getElementById('dialog-content');
const dialogError = document.getElementById('dialog-error');
const statusToast = document.getElementById('studio-status');
const trashIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/></svg>';
let studioData = null;
let toastTimer;
let dialogOpener;
let dialogOnClose = null;
let screenTransition = false;

// Keep the audio element in one stable DOM location throughout navigation.
document.body.append(playback);
window.mountMusicPlayer(document.getElementById('music-controls'), music, {
  getTrack: () => {
    const index = audioAlbum === null ? selected : audioAlbum;
    return { index, title: albums[index].title, artist: albums[index].audio.artist, cover: slots[index].querySelector('.cover-photo').src };
  },
  onSkip: direction => {
    const index = ((audioAlbum === null ? selected : audioAlbum) + direction + albums.length) % albums.length;
    selectAlbum(index);
    updateSelection(index);
    isExtracted = true;
    startAudio('confirmed');
  },
  getTracks: () => albums.map((album, index) => ({ id: index, title: album.title, description: album.audio.artist, image: slots[index].querySelector('.cover-photo').src })),
  onChoose: index => {
    selectAlbum(index);
    updateSelection(index);
    isExtracted = true;
    startAudio('confirmed');
  }
});

window.enterStudio = async function () {
  if (!homeScreen.hidden || screenTransition) return;
  screenTransition = true;
  const start = covers[audioAlbum].getBoundingClientRect();
  cancelPick();
  cancelAnimationFrame(motionFrame);
  motionFrame = null;
  targetSpeed = 0;
  velocity = 0;
  records.forEach(album => { if (album.vanillaTilt) album.vanillaTilt.destroy(); });
  musicScreen.inert = true;
  const exit = reducedMotion.matches ? null : musicScreen.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-12px)' }], { duration: 160, easing: 'ease-out', fill: 'forwards' });
  playback.hidden = false;
  playback.classList.add('is-docked');
  const target = playback.getBoundingClientRect();
  if (!reducedMotion.matches) playback.animate([
    { transform: `translate(${start.left - target.left}px,${start.top - target.top}px) scale(${start.width / target.width},${start.height / target.height})`, opacity: .6 },
    { transform: 'translate(0,0) scale(1)', opacity: 1 }
  ], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
  if (exit) await exit.finished;
  musicScreen.hidden = true;
  musicScreen.inert = false;
  if (exit) exit.cancel();
  homeScreen.hidden = false;
  homeScreen.classList.add('screen-enter');
  document.body.classList.add('home-active');
  window.scrollTo({ top: 0, behavior: 'instant' });
  document.getElementById('profile-name').setAttribute('tabindex', '-1');
  document.getElementById('profile-name').focus({ preventScroll: true });
  screenTransition = false;
};

function toast(message, state = 'success') {
  clearTimeout(toastTimer);
  statusToast.textContent = message;
  statusToast.dataset.state = state;
  statusToast.hidden = false;
  toastTimer = setTimeout(() => { statusToast.hidden = true; }, 4000);
}
async function requestStudio(path, options = {}) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
const jsonOptions = (method, data) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
async function refreshStudio() {
  studioData = await requestStudio('/api/studio');
  renderStudio();
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function actionButton(text, handler, className = 'outline-button') {
  const button = element('button', className, text);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}
function openDialog(title, kicker = 'STUDIO NOTE', onClose = null) {
  dialogOpener = document.activeElement;
  dialogOnClose = onClose;
  document.getElementById('dialog-title').textContent = title;
  document.getElementById('dialog-kicker').textContent = kicker;
  dialogContent.replaceChildren();
  dialogError.textContent = '';
  if (!studioDialog.open) studioDialog.showModal();
}
function closeDialog() {
  if (reducedMotion.matches) { studioDialog.close(); return; }
  studioDialog.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(10px)' }], { duration: 150, easing: 'ease-out' }).finished.then(() => studioDialog.close());
}
document.getElementById('dialog-close').addEventListener('click', closeDialog);
document.getElementById('weather-settings').addEventListener('click', () => {
  if (!studioData.canEdit) return;
  openDialog('天气设置');
  window.studioWeather.openSettings(dialogContent);
});
studioDialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog(); });
studioDialog.addEventListener('close', () => { if (dialogOpener instanceof HTMLElement) dialogOpener.focus({ preventScroll: true }); const onClose = dialogOnClose; dialogOnClose = null; onClose?.(); });
studioDialog.addEventListener('click', event => { if (event.target === studioDialog) { const r = studioDialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeDialog(); } });

const sampleNotes = [
  { id: null, title: '工作室的小事', body: '这是一个示例便签。\n\n你可以在这里记录工作室近况、约妆安排，或任何想分享的事情。正式发布的内容由你来填写。', tone: 'paper' },
  { id: null, title: '灵感碎片', body: '这是一个示例便签。\n\n喜欢的色彩、突然想到的妆容灵感，都可以留在这里。', tone: 'blue' },
  { id: null, title: '最近的心情', body: '这是一个示例便签。\n\n点开标签就能读到完整记录。你可以把它替换成自己的日常。', tone: 'rose' }
].map((note, index) => ({ ...note, x: null, y: null, background: null, pattern: 'plain', shape: 'rounded', rotation: [-3, 2, -2][index] }));
let noteBoard = null;
function renderStudio() {
  const { profile, canEdit } = studioData;
  document.getElementById('profile-about').textContent = profile.name;
  document.getElementById('profile-about').setAttribute('aria-label', `查看个人介绍：${profile.name}`);
  document.getElementById('profile-bio').textContent = profile.bio;
  const avatar = document.getElementById('avatar');
  avatar.replaceChildren();
  if (profile.avatar !== null) {
    const image = element('img'); image.src = `/media/${profile.avatar}`; image.alt = `${profile.name} 的头像`; avatar.append(image);
  } else avatar.append(element('span', '', 'DM'));
  document.querySelectorAll('.owner-only').forEach(node => { node.hidden = !canEdit; });
  window.studioWeather.configure(studioData.weatherCity, canEdit);
  const notesGrid = document.getElementById('notes-grid');
  const notes = studioData.notes.length === 0 ? sampleNotes : studioData.notes;
  if (noteBoard !== null) noteBoard.destroy();
  noteBoard = window.mountNoteBoard(notesGrid, notes, canEdit, {
    onRead: showNote,
    onSave: async (note, position) => {
      await requestStudio(`/api/notes/${note.id}/position`, jsonOptions('PUT', position));
      note.x = position.x; note.y = position.y; toast('便签位置已保存');
    },
    onError: error => toast(error.message, 'error')
  });
  renderLinks(); renderAnnouncements(); renderPhotos(); renderMessages();
}
function renderAnnouncements() {
  const list = document.getElementById('announcement-list');
  list.replaceChildren();
  if (studioData.announcements.length === 0) { list.append(element('p', 'announcement-empty', '暂时没有公告')); return; }
  studioData.announcements.forEach(announcement => {
    const article = element('article', 'announcement'), heading = element('h3');
    heading.append(actionButton(announcement.title, () => showAnnouncement(announcement), 'announcement-title'));
    article.append(heading); list.append(article);
  });
}
function showAnnouncement(announcement) {
  openDialog(announcement.title, '工作室公告');
  dialogContent.append(element('p', 'note-body', announcement.body));
  if (studioData.canEdit) {
    const actions = element('div', 'dialog-actions');
    actions.append(actionButton('编辑公告', () => editAnnouncement(announcement)), actionButton('删除公告', () => deleteItem('announcements', announcement.id), 'text-button danger'));
    dialogContent.append(actions);
  }
}
function editAnnouncement(announcement = null) {
  openDialog(announcement === null ? '发布公告' : '编辑公告', '工作室公告');
  const form = element('form');
  form.innerHTML = '<label>公告标题<input name="title" maxlength="100" required></label><label>公告正文<textarea name="body" rows="8" maxlength="5000" required></textarea></label><button class="solid-button" type="submit">保存公告</button>';
  if (announcement !== null) { form.elements.title.value = announcement.title; form.elements.body.value = announcement.body; }
  formSubmit(form, async data => {
    await requestStudio(announcement === null ? '/api/announcements' : `/api/announcements/${announcement.id}`, jsonOptions(announcement === null ? 'POST' : 'PUT', Object.fromEntries(data)));
    await refreshStudio(); closeDialog(); toast('公告已保存');
  });
  dialogContent.append(form);
}
document.getElementById('announcement-add').addEventListener('click', () => editAnnouncement());
document.getElementById('profile-about').addEventListener('click', () => {
  openDialog(studioData.profile.name, '关于我');
  dialogContent.append(element('p', 'profile-role', 'BJD 化妆师 · 个人工作室'), element('p', 'note-body', studioData.profile.bio));
  if (studioData.canEdit) dialogContent.append(actionButton('编辑个人介绍', editProfile));
});
function showNote(note) {
  openDialog(note.title);
  dialogContent.append(element('p', 'note-body', note.body));
  if (studioData.canEdit) {
    const actions = element('div', 'dialog-actions');
    actions.append(actionButton(note.id === null ? '写成我的便签' : '编辑便签', () => editNote(note)));
    if (note.id !== null) actions.append(actionButton('删除便签', () => deleteItem('notes', note.id), 'text-button danger'));
    dialogContent.append(actions);
  }
}
function formSubmit(form, handler) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    const errorNode = form.querySelector('.form-error') || dialogError;
    const originalLabel = button.textContent;
    errorNode.textContent = ''; button.disabled = true; form.setAttribute('aria-busy', 'true');
    button.textContent = '正在保存…';
    try { await handler(new FormData(form)); }
    catch (error) { errorNode.textContent = error.message; }
    finally { button.disabled = false; button.textContent = originalLabel; form.removeAttribute('aria-busy'); }
  });
}
function editNote(note = null) {
  openDialog(note === null ? '贴一张新便签' : '编辑便签');
  const form = element('form');
  form.innerHTML = '<label>标签文字<input name="title" maxlength="40" required placeholder="给这段记录起个名字"></label><label>记录内容<textarea name="body" rows="4" maxlength="5000" required placeholder="写一点想留下的事…"></textarea></label><div class="note-design-fields"><label>基础配色<select name="tone"><option value="paper">纸白</option><option value="blue">浅蓝</option><option value="rose">浅粉</option></select></label><label>背景颜色<input name="background" type="color"></label><label>纸张图案<select name="pattern"><option value="plain">纯色</option><option value="dots">波点</option><option value="grid">方格</option><option value="lines">横线</option></select></label><label>便签形状<select name="shape"><option value="rounded">圆角纸片</option><option value="square">方形纸片</option><option value="ticket">标签纸片</option></select></label><label>水平位置（%）<input name="x" type="number" min="0" max="100" step="0.01" required></label><label>垂直位置（%）<input name="y" type="number" min="0" max="100" step="0.01" required></label></div><label>旋转角度<input name="rotation" type="range" min="-15" max="15" step="1"><output class="rotation-value"></output></label><div class="note-design-preview" aria-label="便签外观预览"><div class="sticky-note"><strong></strong><small>外观预览</small></div></div><p class="upload-help">保存后可拖动便签顶部居中的胶带区域调整位置，也可聚焦把手使用方向键。</p><button class="solid-button" type="submit">贴到黑板上</button>';
  const design = note === null ? { tone: 'paper', background: null, pattern: 'plain', shape: 'rounded', rotation: -2 } : note;
  const position = note === null ? { x: .12, y: .12 } : window.notePosition(note, Math.max(0, studioData.notes.filter(item => item.x === null).findIndex(item => item.id === note.id)));
  if (note !== null) { form.elements.title.value = note.title; form.elements.body.value = note.body; }
  for (const key of ['tone', 'pattern', 'shape', 'rotation']) form.elements[key].value = design[key];
  form.elements.background.value = design.background === null ? window.noteColors[design.tone] : design.background;
  form.elements.x.value = Number((position.x * 100).toFixed(2)); form.elements.y.value = Number((position.y * 100).toFixed(2));
  const preview = form.querySelector('.note-design-preview .sticky-note');
  const paint = () => {
    window.paintNote(preview, { tone: form.elements.tone.value, background: form.elements.background.value, pattern: form.elements.pattern.value, shape: form.elements.shape.value, rotation: Number(form.elements.rotation.value) });
    preview.querySelector('strong').textContent = form.elements.title.value.trim() === '' ? '我的便签' : form.elements.title.value;
    form.querySelector('.rotation-value').textContent = `${form.elements.rotation.value}°`;
  };
  form.elements.tone.addEventListener('change', () => { form.elements.background.value = window.noteColors[form.elements.tone.value]; paint(); });
  form.addEventListener('input', paint); paint();
  formSubmit(form, async data => {
    const editing = note !== null && note.id !== null;
    const payload = Object.fromEntries(data); payload.x = Number(payload.x) / 100; payload.y = Number(payload.y) / 100; payload.rotation = Number(payload.rotation);
    await requestStudio(editing ? `/api/notes/${note.id}` : '/api/notes', jsonOptions(editing ? 'PUT' : 'POST', payload));
    await refreshStudio(); closeDialog(); toast('便签已保存');
  });
  dialogContent.append(form);
}
async function deleteItem(table, id) {
  dialogError.textContent = '';
  const controls = dialogContent.querySelectorAll('button'); controls.forEach(button => { button.disabled = true; });
  try {
    await requestStudio(`/api/${table}/${id}`, { method: 'DELETE' });
    await refreshStudio(); closeDialog(); toast('已删除');
  } catch (error) { dialogError.textContent = error.message; controls.forEach(button => { button.disabled = false; }); }
}
document.getElementById('note-add').addEventListener('click', () => editNote());

function platformIcon(link) {
  if (link.icon_image === null) return window.studioIcon(link.icon);
  const image = element('img', 'platform-icon'); image.src = `/media/${link.icon_image}`; image.alt = ''; return image;
}
function renderLinks() {
  const container = document.getElementById('social-links'); container.replaceChildren();
  if (studioData.links.length === 0) { container.append(element('p', 'social-empty', studioData.canEdit ? '添加你的平台主页，让喜欢的作品在这里相遇。' : '平台链接尚未设置')); return; }
  studioData.links.forEach(link => {
    const anchor = element('a', 'social-link'); anchor.href = link.url; anchor.target = '_blank'; anchor.rel = 'noopener noreferrer';
    anchor.setAttribute('aria-label', link.name); anchor.title = link.name;
    anchor.append(platformIcon(link)); container.append(anchor);
  });
}
function manageLinks() {
  openDialog('我的平台链接', 'FIND ME ELSEWHERE');
  const list = element('div', 'link-manager');
  if (studioData.links.length === 0) list.append(element('p', 'upload-help', '还没有设置链接，先添加一个平台主页。'));
  studioData.links.forEach(link => {
    const row = element('div', 'link-manager-row'), words = element('div');
    words.append(element('strong', '', link.name), element('small', '', link.url));
    row.append(platformIcon(link), words, actionButton('编辑', () => editLink(link), 'text-button'), actionButton('删除', () => deleteItem('links', link.id), 'text-button danger')); list.append(row);
  });
  list.append(actionButton('添加平台链接', () => editLink(), 'solid-button')); dialogContent.append(list);
}
function editLink(link = null) {
  openDialog(link === null ? '添加平台链接' : '编辑平台链接', 'FIND ME ELSEWHERE');
  const form = element('form');
  form.innerHTML = '<label>显示名称<input name="name" maxlength="40" required placeholder="例如：我的小红书"></label><label>主页网址<input name="url" maxlength="2048" required placeholder="https://… 或 mailto:…" inputmode="url"></label><div class="icon-upload-preview" aria-label="平台图标预览"></div><label>上传平台图标<input name="icon_file" type="file" accept="image/png,image/jpeg,image/webp"></label><p class="upload-help">支持 PNG、JPG、WebP，最大 8 MB。建议使用透明背景的正方形图片。</p><button class="solid-button" type="submit">保存链接</button>';
  if (link !== null) { form.elements.name.value = link.name; form.elements.url.value = link.url; }
  const input = form.elements.icon_file, preview = form.querySelector('.icon-upload-preview');
  input.required = link === null;
  preview.append(link === null ? window.studioIcon('link') : platformIcon(link));
  input.addEventListener('change', () => {
    dialogError.textContent = ''; input.setCustomValidity('');
    const file = input.files[0];
    if (!file) { preview.replaceChildren(link === null ? window.studioIcon('link') : platformIcon(link)); return; }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      input.setCustomValidity('请选择 8 MB 以内的 PNG、JPG 或 WebP 图片'); input.reportValidity(); return;
    }
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      if (input.files[0] !== file) return;
      const image = element('img'); image.src = reader.result; image.alt = '待上传的图标'; preview.replaceChildren(image);
    });
    reader.addEventListener('error', () => { dialogError.textContent = '图片读取失败，请重新选择'; });
    reader.readAsDataURL(file);
  });
  let iconImage = link === null ? null : link.icon_image;
  let uploadedFile = null;
  formSubmit(form, async data => {
    const file = input.files[0];
    if (file && file !== uploadedFile) { iconImage = (await uploadImage(file, 'icon', '')).id; uploadedFile = file; }
    const payload = { name: data.get('name'), url: data.get('url'), icon: link === null ? 'link' : link.icon, icon_image: iconImage };
    await requestStudio(link === null ? '/api/links' : `/api/links/${link.id}`, jsonOptions(link === null ? 'POST' : 'PUT', payload));
    await refreshStudio(); closeDialog(); toast('平台链接已保存');
  });
  dialogContent.append(form);
}
document.getElementById('links-edit').addEventListener('click', manageLinks);
function editProfile() {
  openDialog('关于我', 'A LITTLE ABOUT ME');
  const form = element('form');
  form.innerHTML = '<label>名字<input name="name" maxlength="60" required></label><label>个人介绍<textarea name="bio" rows="6" maxlength="2000" required></textarea></label><button class="solid-button" type="submit">保存介绍</button>';
  form.elements.name.value = studioData.profile.name; form.elements.bio.value = studioData.profile.bio;
  formSubmit(form, async data => { await requestStudio('/api/profile', jsonOptions('PUT', Object.fromEntries(data))); await refreshStudio(); closeDialog(); toast('个人介绍已保存'); });
  dialogContent.append(form);
}
document.getElementById('profile-edit').addEventListener('click', editProfile);
async function uploadImage(file, kind, caption, albumId = null) {
  if (file.size > 8 * 1024 * 1024) throw new Error('请选择 8 MB 以内的图片');
  const form = new FormData(); form.set('file', file); form.set('kind', kind); form.set('caption', caption);
  if (albumId !== null) form.set('album_id', albumId);
  return requestStudio('/api/images', { method: 'POST', body: form });
}
document.getElementById('avatar-upload').addEventListener('click', () => document.getElementById('avatar-file').click());
document.getElementById('avatar-file').addEventListener('change', async event => {
  const file = event.target.files[0]; if (!file) return;
  const button = document.getElementById('avatar-upload'); button.disabled = true;
  try { await uploadImage(file, 'avatar', ''); await refreshStudio(); toast('头像已更新'); }
  catch (error) { toast(error.message, 'error'); }
  finally { button.disabled = false; event.target.value = ''; }
});
const photoStacks = new Map();
function renderPhotos() {
  const grid = document.getElementById('photo-grid');
  const groups = studioData.albums.map(album => ({ ...album, photos: studioData.photos.filter(photo => photo.album_id === album.id) }));
  const legacy = studioData.photos.filter(photo => photo.album_id === null);
  if (legacy.length > 0 || groups.length === 0) groups.unshift({ id: null, name: '我的相册', photos: legacy });
  const keys = new Set(groups.map(group => group.id));
  for (const [key, view] of photoStacks) {
    if (!keys.has(key)) { if (view.stack !== null) view.stack.destroy(); view.node.remove(); photoStacks.delete(key); }
  }
  groups.forEach((group, position) => {
    const signature = JSON.stringify([group, studioData.canEdit]);
    let view = photoStacks.get(group.id);
    if (!view || view.signature !== signature) {
      if (view) { if (view.stack !== null) view.stack.destroy(); view.node.remove(); }
      const node = element('section', 'studio-album'); node.setAttribute('aria-label', group.name);
      const isDemo = group.id === null && group.photos.length === 0;
      const heading = element('div', 'studio-album-heading'), words = element('div');
      words.append(element('h3', '', group.name), element('p', '', isDemo ? '示意照片' : `${group.photos.length} 张照片`)); heading.append(words);
      if (studioData.canEdit) heading.append(actionButton('添加照片', () => openPhotoUpload(group), 'outline-button'));
      const panel = element('div', 'photo-stack-panel'); node.append(heading, panel);
      let stack = null;
      if (group.photos.length > 0 || isDemo) {
        const items = isDemo ? [
          { title: 'Blue hour', image: 'assets/ocean.jpg' },
          { title: 'Moonrise', image: 'assets/night.jpg' },
          { title: 'Pink drift', image: 'assets/flowers.jpg' },
          { title: 'Sea breeze', image: 'assets/sea.jpg' }
        ] : group.photos.map((photo, index) => ({ title: photo.caption === '' ? `照片 ${index + 1}` : photo.caption, image: `/media/${photo.id}`, photo }));
        stack = createPhotoStack(panel, items, item => {
          if (group.name === '山野' && typeof window.openExplodedAlbum === 'function') {
            window.openExplodedAlbum(items, (selected, card) => {
              if (isDemo) {
                openDialog(selected.title, '示意照片');
                const image = element('img', 'dialog-photo'); image.src = selected.image; image.alt = selected.title; dialogContent.append(image);
              } else {
                showPhoto(selected.photo, () => { card.classList.add('is-returning'); setTimeout(() => card.classList.remove('is-returning'), 420); });
              }
            });
            return;
          }
          if (isDemo) {
            openDialog(item.title, '示意照片');
            const image = element('img', 'dialog-photo'); image.src = item.image; image.alt = item.title; dialogContent.append(image);
          } else showPhoto(item.photo);
        });
      } else {
        const empty = element('div', 'empty-album');
        empty.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="2"/><path d="m3 17 5-5 4 4 4-6 5 7"/></svg>';
        empty.append(element('p', '', '这个相册还没有照片'));
        if (studioData.canEdit) empty.append(actionButton('上传第一组照片', () => openPhotoUpload(group), 'text-button'));
        panel.append(empty);
      }
      view = { signature, node, stack }; photoStacks.set(group.id, view);
    }
    if (grid.children[position] !== view.node) grid.insertBefore(view.node, grid.children.item(position));
  });
}
function showPhoto(photo, onClose = null) {
  openDialog(photo.caption ? photo.caption : '相册里的一个瞬间', 'COLLECTED MOMENTS', onClose);
  const image = element('img', 'dialog-photo'); image.src = `/media/${photo.id}`; image.alt = photo.caption || '工作室相册照片'; dialogContent.append(image);
  if (studioData.canEdit) { const actions = element('div', 'dialog-actions'); actions.append(actionButton('删除这张照片', () => deleteItem('images', photo.id), 'text-button danger')); dialogContent.append(actions); }
}
function openPhotoUpload(album) {
  openDialog(`添加到 ${album.name}`, 'ADD TO MY ALBUM');
  const form = element('form');
  form.innerHTML = '<label>选择照片<input name="files" type="file" accept="image/jpeg,image/png,image/webp" multiple required></label><p class="upload-help">支持 JPG、PNG、WebP，每张不超过 8 MB。可以一次选择多张。</p><label>想为这些照片写点什么<input name="caption" maxlength="160" placeholder="一句简短的记录，可不填"></label><button class="solid-button" type="submit">上传到相册</button>';
  formSubmit(form, async data => {
    const files = data.getAll('files');
    for (const file of files) if (file.size > 8 * 1024 * 1024) throw new Error(`${file.name} 超过了 8 MB`);
    for (let i = 0; i < files.length; i++) {
      form.querySelector('[type="submit"]').textContent = `正在上传 ${i + 1} / ${files.length}`;
      await uploadImage(files[i], 'photo', data.get('caption'), album.id);
      await refreshStudio();
    }
    closeDialog(); toast('照片已加入相册');
  }); dialogContent.append(form);
}
document.getElementById('album-add').addEventListener('click', () => {
  openDialog('创建一个新相册', 'A NEW COLLECTION');
  const form = element('form');
  form.innerHTML = '<label>相册名称<input name="name" maxlength="60" required placeholder="例如：妆面作品、日常记录"></label><button class="solid-button" type="submit">创建相册</button>';
  formSubmit(form, async data => {
    await requestStudio('/api/albums', jsonOptions('POST', Object.fromEntries(data)));
    await refreshStudio(); closeDialog(); toast('相册已创建，可以添加照片了');
  });
  dialogContent.append(form);
});
function renderMessages() {
  const list = document.getElementById('messages'); list.replaceChildren();
  if (studioData.messages.length === 0) { list.append(element('p', 'empty-messages', '这里还很安静，来留下第一句话吧。')); return; }
  studioData.messages.forEach(message => {
    const item = element('article', 'message'), top = element('div', 'message-top');
    const time = element('time', '', new Date(message.created_at).toLocaleDateString('zh-CN')); time.dateTime = message.created_at;
    top.append(element('strong', '', message.name), time);
    if (studioData.canEdit) {
      const remove = actionButton('', () => {
        openDialog('管理留言', 'GUESTBOOK'); dialogContent.append(element('p', 'note-body', `${message.name}\n${message.body}`));
        const actions = element('div', 'dialog-actions'); actions.append(actionButton('删除这条留言', () => deleteItem('messages', message.id), 'text-button danger')); dialogContent.append(actions);
      }, 'icon-button'); remove.innerHTML = trashIcon; remove.setAttribute('aria-label', '管理这条留言'); top.append(remove);
    }
    item.append(top, element('p', '', message.body)); list.append(item);
  });
}
formSubmit(document.getElementById('message-form'), async data => {
  await requestStudio('/api/messages', jsonOptions('POST', Object.fromEntries(data)));
  document.getElementById('message-form').reset(); await refreshStudio(); toast('留言已留下，谢谢你');
});
if (window.STUDIO_OFFLINE === true) {
  studioData = { profile: { name: document.getElementById('profile-name').textContent, bio: document.getElementById('profile-bio').textContent, avatar: null }, notes: [], photos: [], albums: [], messages: [], links: [], announcements: [], weatherCity: null, canEdit: false };
  renderStudio();
  document.getElementById('message-form').hidden = true;
  document.getElementById('messages').textContent = '这是离线外观预览，上传、编辑和留言请在网站中使用。';
} else refreshStudio().catch(error => { toast(`主页内容未能载入：${error.message}`, 'error'); });
