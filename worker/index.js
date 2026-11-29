const initialProfile = { name: 'Day Miyoshi', bio: '我是 Day Miyoshi，一名 BJD 化妆师。\n这里会慢慢收集我的作品、日常，以及一些想留下来的小事。', avatar: null };
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const canEdit = (request, env) => Boolean(env.STUDIO_OWNER_EMAIL && request.headers.get('oai-authenticated-user-email')?.toLowerCase() === env.STUDIO_OWNER_EMAIL.toLowerCase());
function textField(data, key, max) {
  if (typeof data[key] !== 'string' || !data[key].trim() || data[key].trim().length > max) throw new HttpError(400, `${key} 内容为空或超过长度限制`);
  return data[key].trim();
}
async function bodyJSON(request) {
  if (Number(request.headers.get('content-length')) > 20000) throw new HttpError(413, '内容太长了');
  try { return await request.json(); } catch { throw new HttpError(400, '请求内容格式不正确'); }
}
function unitPosition(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) throw new HttpError(400, '便签位置必须在黑板范围内');
  return value;
}
function noteDesign(data, previous) {
  const defaults = previous === null ? { x: null, y: null, background: null, pattern: 'plain', shape: 'rounded', rotation: 0 } : previous;
  const result = Object.fromEntries(['x', 'y', 'background', 'pattern', 'shape', 'rotation'].map(key => [key, data[key] === undefined ? defaults[key] : data[key]]));
  if (result.x !== null) unitPosition(result.x);
  if (result.y !== null) unitPosition(result.y);
  if ((result.x === null) !== (result.y === null)) throw new HttpError(400, '请同时设置水平和垂直位置');
  if (result.background !== null && (typeof result.background !== 'string' || !/^#[0-9a-f]{6}$/i.test(result.background))) throw new HttpError(400, '便签颜色格式不正确');
  if (!['plain', 'dots', 'grid', 'lines'].includes(result.pattern)) throw new HttpError(400, '请选择有效的便签图案');
  if (!['rounded', 'square', 'ticket'].includes(result.shape)) throw new HttpError(400, '请选择有效的便签形状');
  if (!Number.isInteger(result.rotation) || result.rotation < -15 || result.rotation > 15) throw new HttpError(400, '旋转角度应在 -15 到 15 度之间');
  return result;
}
function linkFields(data) {
  const name = textField(data, 'name', 40), url = textField(data, 'url', 2048), icon = textField(data, 'icon', 20);
  let parsed;
  try { parsed = new URL(url); } catch { throw new HttpError(400, '请输入完整的平台主页网址'); }
  if (!['https:', 'http:', 'mailto:'].includes(parsed.protocol) || parsed.username || parsed.password || (parsed.protocol === 'mailto:' && !parsed.pathname)) throw new HttpError(400, '链接仅支持 http、https 或邮箱地址');
  if (!['link', 'book', 'video', 'music', 'instagram', 'youtube', 'tiktok', 'mail', 'heart'].includes(icon)) throw new HttpError(400, '请选择列表中的图标');
  return { name, url: parsed.href, icon };
}
async function studio(request, env) {
  const [profile, notes, photos, messages, albums, links, weather, announcements] = await Promise.all([
    env.DB.prepare('SELECT name, bio, avatar FROM profile WHERE id = 1').first(),
    env.DB.prepare('SELECT * FROM notes ORDER BY created_at DESC').all(),
    env.DB.prepare("SELECT * FROM images WHERE kind = 'photo' ORDER BY created_at DESC").all(),
    env.DB.prepare('SELECT * FROM messages ORDER BY created_at DESC LIMIT 100').all(),
    env.DB.prepare('SELECT * FROM albums ORDER BY created_at DESC').all(),
    env.DB.prepare('SELECT * FROM links ORDER BY created_at ASC, id ASC').all(),
    env.DB.prepare('SELECT city FROM weather_settings WHERE id = 1').first(),
    env.DB.prepare('SELECT * FROM announcements ORDER BY created_at DESC, id DESC').all()
  ]);
  return json({ profile: profile === null ? initialProfile : profile, notes: notes.results, photos: photos.results, messages: messages.results, albums: albums.results, links: links.results, weatherCity: weather === null ? null : JSON.parse(weather.city), announcements: announcements.results, canEdit: canEdit(request, env) });
}
async function api(request, env, path) {
  if (request.method === 'GET' && path === '/api/studio') return studio(request, env);
  if (request.method === 'GET') throw new HttpError(404, '没有找到内容');
  if (!['POST', 'PUT', 'DELETE'].includes(request.method)) throw new HttpError(405, '不支持的操作');
  const origin = request.headers.get('origin');
  if (origin !== new URL(request.url).origin) throw new HttpError(403, '请从本站提交');
  if (path !== '/api/messages' || request.method !== 'POST') {
    if (!canEdit(request, env)) throw new HttpError(403, '只有站主可以管理内容');
  }
  if (path === '/api/weather-settings' && request.method === 'PUT') {
    const data = await bodyJSON(request);
    if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, '城市设置格式不正确');
    const city = { name: textField(data, 'name', 100), latitude: data.latitude, longitude: data.longitude };
    if (typeof city.latitude !== 'number' || !Number.isFinite(city.latitude) || Math.abs(city.latitude) > 90 || typeof city.longitude !== 'number' || !Number.isFinite(city.longitude) || Math.abs(city.longitude) > 180) throw new HttpError(400, '请选择有效的城市坐标');
    for (const key of ['admin1', 'country']) if (data[key] !== undefined) city[key] = textField(data, key, 100);
    await env.DB.prepare('INSERT INTO weather_settings (id, city) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET city=excluded.city').bind(JSON.stringify(city)).run();
    return json({ city });
  }
  if (path === '/api/announcements' && request.method === 'POST' || /^\/api\/announcements\/[\w-]+$/.test(path) && request.method === 'PUT') {
    const data = await bodyJSON(request);
    if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, '公告格式不正确');
    const title = textField(data, 'title', 100), body = textField(data, 'body', 5000);
    const id = request.method === 'POST' ? crypto.randomUUID() : path.split('/').pop();
    if (request.method === 'PUT' && await env.DB.prepare('SELECT id FROM announcements WHERE id = ?').bind(id).first() === null) throw new HttpError(404, '这条公告不存在');
    await env.DB.prepare('INSERT INTO announcements (id, title, body, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, body=excluded.body').bind(id, title, body, new Date().toISOString()).run();
    return json({ id }, request.method === 'POST' ? 201 : 200);
  }
  if (path === '/api/profile' && request.method === 'PUT') {
    const data = await bodyJSON(request);
    const name = textField(data, 'name', 60), bio = textField(data, 'bio', 2000);
    const current = await env.DB.prepare('SELECT avatar FROM profile WHERE id = 1').first();
    await env.DB.prepare('INSERT INTO profile (id, name, bio, avatar) VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, bio=excluded.bio').bind(name, bio, current === null ? null : current.avatar).run();
    return json({ ok: true });
  }
  if (path === '/api/notes' && request.method === 'POST' || /^\/api\/notes\/[\w-]+$/.test(path) && request.method === 'PUT') {
    const data = await bodyJSON(request);
    const title = textField(data, 'title', 40), body = textField(data, 'body', 5000), tone = textField(data, 'tone', 12);
    if (!['paper', 'blue', 'rose'].includes(tone)) throw new HttpError(400, '便签颜色不正确');
    const id = request.method === 'POST' ? crypto.randomUUID() : path.split('/').pop();
    const previous = request.method === 'POST' ? null : await env.DB.prepare('SELECT * FROM notes WHERE id = ?').bind(id).first();
    if (request.method === 'PUT' && previous === null) throw new HttpError(404, '这张便签不存在');
    const design = noteDesign(data, previous);
    await env.DB.prepare('INSERT INTO notes (id, title, body, tone, x, y, background, pattern, shape, rotation, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, body=excluded.body, tone=excluded.tone, x=excluded.x, y=excluded.y, background=excluded.background, pattern=excluded.pattern, shape=excluded.shape, rotation=excluded.rotation').bind(id, title, body, tone, design.x, design.y, design.background, design.pattern, design.shape, design.rotation, new Date().toISOString()).run();
    return json({ id }, request.method === 'POST' ? 201 : 200);
  }
  const positionUpdate = path.match(/^\/api\/notes\/([\w-]+)\/position$/);
  if (positionUpdate && request.method === 'PUT') {
    const data = await bodyJSON(request), x = unitPosition(data.x), y = unitPosition(data.y);
    const result = await env.DB.prepare('UPDATE notes SET x = ?, y = ? WHERE id = ?').bind(x, y, positionUpdate[1]).run();
    if (result.meta.changes === 0) throw new HttpError(404, '这张便签不存在');
    return json({ ok: true });
  }
  if (path === '/api/links' && request.method === 'POST' || /^\/api\/links\/[\w-]+$/.test(path) && request.method === 'PUT') {
    const body = await bodyJSON(request), data = linkFields(body);
    const id = request.method === 'POST' ? crypto.randomUUID() : path.split('/').pop();
    const previous = request.method === 'POST' ? null : await env.DB.prepare('SELECT * FROM links WHERE id = ?').bind(id).first();
    if (request.method === 'PUT' && previous === null) throw new HttpError(404, '这个链接不存在');
    const iconImage = body.icon_image === undefined ? (previous === null ? null : previous.icon_image) : body.icon_image;
    if (iconImage !== null) {
      if (typeof iconImage !== 'string' || !/^[\w-]+$/.test(iconImage) || await env.DB.prepare("SELECT id FROM images WHERE id = ? AND kind = 'icon'").bind(iconImage).first() === null) throw new HttpError(400, '请先上传有效的平台图标');
    }
    if (request.method === 'POST') await env.DB.prepare('INSERT INTO links (id, name, url, icon, icon_image, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, data.name, data.url, data.icon, iconImage, new Date().toISOString()).run();
    else await env.DB.prepare('UPDATE links SET name = ?, url = ?, icon = ?, icon_image = ? WHERE id = ?').bind(data.name, data.url, data.icon, iconImage, id).run();
    return json({ id }, request.method === 'POST' ? 201 : 200);
  }
  if (path === '/api/messages' && request.method === 'POST') {
    const data = await bodyJSON(request);
    const name = textField(data, 'name', 40), body = textField(data, 'body', 1000);
    const id = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO messages (id, name, body, created_at) VALUES (?, ?, ?, ?)').bind(id, name, body, new Date().toISOString()).run();
    return json({ id }, 201);
  }
  if (path === '/api/images' && request.method === 'POST') {
    if (Number(request.headers.get('content-length')) > 9 * 1024 * 1024) throw new HttpError(413, '图片不能超过 8 MB');
    const form = await request.formData(), file = form.get('file'), kind = form.get('kind');
    if (!(file instanceof File) || file.size === 0 || file.size > 8 * 1024 * 1024) throw new HttpError(400, '请选择 8 MB 以内的图片');
    if (!['photo', 'avatar', 'icon'].includes(kind)) throw new HttpError(400, '图片用途不正确');
    const albumId = form.get('album_id');
    if (albumId !== null) {
      if (kind !== 'photo' || typeof albumId !== 'string' || await env.DB.prepare('SELECT id FROM albums WHERE id = ?').bind(albumId).first() === null) throw new HttpError(400, '指定的相册不存在');
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const isJpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    const isPng = bytes.slice(0, 8).join(',') === '137,80,78,71,13,10,26,10';
    const isWebp = String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
    const mime = isJpeg ? 'image/jpeg' : isPng ? 'image/png' : isWebp ? 'image/webp' : null;
    if (mime === null) throw new HttpError(400, '仅支持 JPG、PNG 或 WebP 图片');
    const id = crypto.randomUUID(), captionValue = form.get('caption');
    const caption = typeof captionValue === 'string' ? captionValue.trim().slice(0, 160) : '';
    await env.BUCKET.put(id, bytes, { httpMetadata: { contentType: mime } });
    await env.DB.prepare('INSERT INTO images (id, kind, mime, caption, album_id, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, kind, mime, caption, albumId, new Date().toISOString()).run();
    if (kind === 'avatar') {
      const current = await env.DB.prepare('SELECT * FROM profile WHERE id = 1').first();
      const profile = current === null ? initialProfile : current;
      await env.DB.prepare('INSERT INTO profile (id, name, bio, avatar) VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET avatar=excluded.avatar').bind(profile.name, profile.bio, id).run();
    }
    return json({ id }, 201);
  }
  if (path === '/api/albums' && request.method === 'POST') {
    const data = await bodyJSON(request), name = textField(data, 'name', 60), id = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO albums (id, name, created_at) VALUES (?, ?, ?)').bind(id, name, new Date().toISOString()).run();
    return json({ id }, 201);
  }
  const deletion = path.match(/^\/api\/(notes|images|messages|links|announcements)\/([\w-]+)$/);
  if (deletion && request.method === 'DELETE') {
    const [, table, id] = deletion;
    if (table === 'images') await env.BUCKET.delete(id);
    await env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run();
    return json({ ok: true });
  }
  throw new HttpError(404, '没有找到内容');
}
const assetCache = new Map();
function staticAsset(request, path) {
  const key = path === '/' ? '/index.html' : path;
  const asset = embeddedAssets[key];
  if (!asset) return new Response('Not found', { status: 404 });
  let bytes = assetCache.get(key);
  if (!bytes) { bytes = Uint8Array.from(atob(asset.data), c => c.charCodeAt(0)); assetCache.set(key, bytes); }
  const headers = { 'Content-Type': asset.type, 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes', 'Cache-Control': key.endsWith('.mp3') || key.endsWith('.jpg') ? 'public, max-age=86400' : 'no-cache' };
  const range = request.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/);
  if (range) {
    const start = Number(range[1]), end = range[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1;
    if (start > end || start >= bytes.length) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${bytes.length}` } });
    headers['Content-Range'] = `bytes ${start}-${end}/${bytes.length}`;
    headers['Content-Length'] = String(end - start + 1);
    return new Response(request.method === 'HEAD' ? null : bytes.slice(start, end + 1), { status: 206, headers });
  }
  headers['Content-Length'] = String(bytes.length);
  return new Response(request.method === 'HEAD' ? null : bytes, { headers });
}
export default {
  async fetch(request, env) {
    try {
      const path = new URL(request.url).pathname;
      if (path.startsWith('/api/')) return await api(request, env, path);
      if (path.startsWith('/media/')) {
        const id = path.slice(7);
        if (!/^[\w-]+$/.test(id)) throw new HttpError(404, '没有找到图片');
        const file = await env.BUCKET.get(id);
        if (!file) throw new HttpError(404, '没有找到图片');
        return new Response(file.body, { headers: { 'Content-Type': file.httpMetadata.contentType, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
      }
      return staticAsset(request, path);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error('Studio request failed', error);
      return json({ error: '保存服务暂时不可用，请稍后重试' }, 500);
    }
  }
};
