import { WeatherScene } from '../vendor/weather-animations/core.esm.js';
import { cityLabel, validateCity, weatherView } from './weather-model.js';

const byId = id => document.getElementById(id);
const sceneRoot = byId('weather-scene'), form = byId('weather-search'), input = byId('weather-city');
const results = byId('weather-results'), status = byId('weather-status'), toggle = byId('weather-toggle');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
let city = null, view = null, scene = null, frame = null, previousTime = null, refreshTimer = null;
let weatherRequest = null, searchRequest = null, loadedAt = 0, enabled = true;

function announce(message, error = false) {
  status.textContent = message;
  status.toggleAttribute('data-error', error);
}
function savePreference(key, value) {
  try { window.localStorage.setItem(key, value); }
  catch (error) { console.warn('无法保存天气偏好', error); }
}
function reveal(node) {
  if (!reduced.matches) node.animate([{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 180, easing: 'ease-out' });
}
function visible() { return document.body.classList.contains('home-active') && !document.hidden; }
function tick(time) {
  if (previousTime === null || time - previousTime >= 1000 / 30) {
    scene.advance(1, previousTime === null ? 1 / 30 : Math.min(.1, (time - previousTime) / 1000));
    previousTime = time;
  }
  frame = requestAnimationFrame(tick);
}
function syncScene() {
  const active = visible() && enabled && view !== null;
  document.body.classList.toggle('weather-active', enabled && view !== null);
  if (frame !== null && (!active || reduced.matches)) { cancelAnimationFrame(frame); frame = null; previousTime = null; }
  if (!active) return;
  if (scene === null) {
    scene = new WeatherScene(sceneRoot, { manual: true });
    scene.set({ condition: view.condition, time: view.time, intensity: 'light', fidelity: 'subtle', transitionMs: 320 });
    scene.advance(1, 1 / 30);
  }
  if (reduced.matches) scene.advance(1, .32);
  else if (frame === null) frame = requestAnimationFrame(tick);
}
function applyWeather(nextCity, data) {
  view = weatherView(data); city = validateCity(nextCity); loadedAt = Date.now();
  byId('weather-place').textContent = cityLabel(city);
  byId('weather-temperature').textContent = view.temperature;
  byId('weather-condition').textContent = view.label;
  byId('weather-details').textContent = view.details;
  byId('weather-updated').textContent = `${view.updated} 更新`;
  byId('weather-reading').hidden = false;
  toggle.hidden = false;
  input.value = '';
  announce('每 15 分钟自动更新');
  if (scene !== null) scene.set({ condition: view.condition, time: view.time, intensity: 'light', fidelity: 'subtle', transitionMs: 320 });
  syncVisibility(); reveal(byId('weather-reading'));
  savePreference('day-miyoshi-weather-city', JSON.stringify(city));
}
async function getJSON(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(response.status === 429 ? '天气服务繁忙，请稍后重试' : '天气服务暂时不可用，请稍后重试');
  return response.json();
}
async function loadWeather(nextCity) {
  validateCity(nextCity);
  if (weatherRequest !== null) weatherRequest.abort();
  const request = new AbortController(); weatherRequest = request;
  announce(`正在获取 ${nextCity.name} 的天气`);
  const params = new URLSearchParams({ latitude: nextCity.latitude, longitude: nextCity.longitude, current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day', timezone: 'auto' });
  try {
    const data = await getJSON(`https://api.open-meteo.com/v1/forecast?${params}`, request.signal);
    if (!request.signal.aborted) applyWeather(nextCity, data);
  } catch (error) {
    if (error.name !== 'AbortError') { console.warn('获取天气失败', error); announce(view === null ? '暂时无法获取天气，请稍后重新选择城市' : '更新失败，正在显示上次获取的天气', true); }
  } finally { if (weatherRequest === request) weatherRequest = null; }
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  const query = input.value.trim();
  if (query.length < 2) { announce('请输入至少两个字的城市或区县名称', true); return; }
  if (searchRequest !== null) searchRequest.abort();
  const request = new AbortController(); searchRequest = request;
  results.replaceChildren(); results.hidden = true;
  announce('正在查找城市'); form.setAttribute('aria-busy', 'true');
  try {
    const data = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: query, count: '5', language: 'zh', format: 'json' })}`, request.signal);
    if (request.signal.aborted) return;
    if (data.results === undefined) { announce('没有找到这个城市，请尝试城市名或拼音'); return; }
    if (!Array.isArray(data.results)) throw new Error('城市查询结果格式不正确');
    data.results.forEach(result => {
      const match = validateCity(result), button = document.createElement('button');
      button.type = 'button'; button.textContent = cityLabel(match);
      button.addEventListener('click', () => { results.hidden = true; results.replaceChildren(); loadWeather(match); });
      results.append(button);
    });
    results.hidden = data.results.length === 0;
    announce(data.results.length > 0 ? '请选择对应的城市' : '没有找到这个城市，请尝试城市名或拼音');
    reveal(results);
  } catch (error) {
    if (error.name !== 'AbortError') { console.warn('查找城市失败', error); announce('暂时无法查找城市，请稍后重试', true); }
  } finally { if (searchRequest === request) { searchRequest = null; form.removeAttribute('aria-busy'); } }
});
input.addEventListener('input', () => {
  if (searchRequest !== null) searchRequest.abort();
  results.hidden = true; results.replaceChildren();
});
form.addEventListener('keydown', event => { if (event.key === 'Escape') { results.hidden = true; input.focus(); } });
toggle.addEventListener('click', () => {
  enabled = !enabled;
  toggle.setAttribute('aria-pressed', String(enabled)); toggle.textContent = enabled ? '关闭背景' : '开启背景';
  savePreference('day-miyoshi-weather-enabled', String(enabled)); syncScene();
});
function syncVisibility() {
  syncScene();
  clearTimeout(refreshTimer);
  if (!visible() || city === null) return;
  const remaining = 15 * 60 * 1000 - (Date.now() - loadedAt);
  if (remaining <= 0 && weatherRequest === null) loadWeather(city);
  refreshTimer = setTimeout(syncVisibility, remaining > 0 ? remaining : 15 * 60 * 1000);
}
let wasHome = document.body.classList.contains('home-active');
new MutationObserver(() => {
  const isHome = document.body.classList.contains('home-active');
  if (isHome !== wasHome) { wasHome = isHome; syncVisibility(); }
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });
document.addEventListener('visibilitychange', syncVisibility);
reduced.addEventListener('change', syncScene);
new ResizeObserver(() => { if (scene !== null && reduced.matches && visible()) scene.advance(0); }).observe(sceneRoot);
try {
  const saved = window.localStorage.getItem('day-miyoshi-weather-city');
  if (saved !== null) city = validateCity(JSON.parse(saved));
  enabled = window.localStorage.getItem('day-miyoshi-weather-enabled') !== 'false';
} catch (error) { console.warn('无法恢复天气偏好', error); }
toggle.setAttribute('aria-pressed', String(enabled)); toggle.textContent = enabled ? '关闭背景' : '开启背景';
syncVisibility();
