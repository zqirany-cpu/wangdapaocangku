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
let screenTransition = false;

// Keep the audio element in one stable DOM location throughout navigation.
document.body.append(playback);
window.mountMusicPlayer(document.getElementById('music-controls'), music, {
  getTrack: () => {
    const index = audioAlbum === null ? selected : audioAlbum;
    return { title: albums[index].title, artist: albums[index].audio.artist, cover: slots[index].querySelector('.cover-photo').src };
  },
  onSkip: direction => {
    const index = ((audioAlbum === null ? selected : audioAlbum) + direction + albums.length) % albums.length;
    selectAlbum(index);
    updateSelection(index);
    isExtracted = true;
    startAudio('confirmed');
  },
  onChoose: () => changeMusic.click()
});
const changeMusic = document.createElement('button');
changeMusic.className = 'change-music';
changeMusic.textContent = '换首音乐';
playback.append(changeMusic);
changeMusic.addEventListener('click', () => {
  if (screenTransition) return;
  homeScreen.hidden = true;
  musicScreen.hidden = false;
  document.body.classList.remove('home-active');
  musicScreen.classList.add('screen-enter');
  window.scrollTo({ top: 0, behavior: 'instant' });
  finishMotion(selected);
  covers[selected].focus({ preventScroll: true });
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
function openDialog(title, kicker = 'STUDIO NOTE') {
  dialogOpener = document.activeElement;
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
studioDialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog(); });
studioDialog.addEventListener('close', () => { if (dialogOpener instanceof HTMLElement) dialogOpener.focus({ preventScroll: true }); });
studioDialog.addEventListener('click', event => { if (event.target === studioDialog) { const r = studioDialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeDialog(); } });

const sampleNotes = [
  { id: null, title: '工作室的小事', body: '这是一个示例便签。\n\n你可以在这里记录工作室近况、约妆安排，或任何想分享的事情。正式发布的内容由你来填写。', tone: 'paper' },
  { id: null, title: '灵感碎片', body: '这是一个示例便签。\n\n喜欢的色彩、突然想到的妆容灵感，都可以留在这里。', tone: 'blue' },
  { id: null, title: '最近的心情', body: '这是一个示例便签。\n\n点开标签就能读到完整记录。你可以把它替换成自己的日常。', tone: 'rose' }
];
function renderStudio() {
  const { profile, canEdit } = studioData;
  document.getElementById('profile-name').textContent = profile.name;
  document.getElementById('profile-bio').textContent = profile.bio;
  const avatar = document.getElementById('avatar');
  avatar.replaceChildren();
  if (profile.avatar !== null) {
    const image = element('img'); image.src = `/media/${profile.avatar}`; image.alt = `${profile.name} 的头像`; avatar.append(image);
  } else avatar.append(element('span', '', 'DM'));
  document.querySelectorAll('.owner-only').forEach(node => { node.hidden = !canEdit; });
  const notesGrid = document.getElementById('notes-grid'); notesGrid.replaceChildren();
  const notes = studioData.notes.length === 0 ? sampleNotes : studioData.notes;
  notes.forEach((note, index) => {
    const button = actionButton('', () => showNote(note), `sticky-note ${note.tone}`);
    button.style.setProperty('--tilt', `${[-3, 2, -2, 3][index % 4]}deg`);
    button.append(element('strong', '', note.title), element('span', 'note-line'), element('small', '', note.id === null ? '示例便签 · 点击展开' : '点击阅读'));
    notesGrid.append(button);
  });
  renderPhotos(); renderMessages();
}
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
  form.innerHTML = '<label>标签文字<input name="title" maxlength="40" required placeholder="给这段记录起个名字"></label><label>记录内容<textarea name="body" rows="7" maxlength="5000" required placeholder="写一点想留下的事…"></textarea></label><label>便签颜色<select name="tone"><option value="paper">纸白</option><option value="blue">浅蓝</option><option value="rose">浅粉</option></select></label><button class="solid-button" type="submit">贴到黑板上</button>';
  if (note !== null) { form.elements.title.value = note.title; form.elements.body.value = note.body; form.elements.tone.value = note.tone; }
  formSubmit(form, async data => {
    const editing = note !== null && note.id !== null;
    await requestStudio(editing ? `/api/notes/${note.id}` : '/api/notes', jsonOptions(editing ? 'PUT' : 'POST', Object.fromEntries(data)));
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
document.getElementById('profile-edit').addEventListener('click', () => {
  openDialog('关于我', 'A LITTLE ABOUT ME');
  const form = element('form');
  form.innerHTML = '<label>名字<input name="name" maxlength="60" required></label><label>个人介绍<textarea name="bio" rows="6" maxlength="2000" required></textarea></label><button class="solid-button" type="submit">保存介绍</button>';
  form.elements.name.value = studioData.profile.name; form.elements.bio.value = studioData.profile.bio;
  formSubmit(form, async data => { await requestStudio('/api/profile', jsonOptions('PUT', Object.fromEntries(data))); await refreshStudio(); closeDialog(); toast('个人介绍已保存'); });
  dialogContent.append(form);
});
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
function showPhoto(photo) {
  openDialog(photo.caption ? photo.caption : '相册里的一个瞬间', 'COLLECTED MOMENTS');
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
  studioData = { profile: { name: document.getElementById('profile-name').textContent, bio: document.getElementById('profile-bio').innerText, avatar: null }, notes: [], photos: [], albums: [], messages: [], canEdit: false };
  renderStudio();
  document.getElementById('message-form').hidden = true;
  document.getElementById('messages').textContent = '这是离线外观预览，上传、编辑和留言请在网站中使用。';
} else refreshStudio().catch(error => { toast(`主页内容未能载入：${error.message}`, 'error'); });
