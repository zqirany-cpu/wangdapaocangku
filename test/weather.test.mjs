import test from 'node:test';
import assert from 'node:assert/strict';
import { cityLabel, validateCity, weatherView } from '../components/weather-model.js';

const current = { temperature_2m: 0, apparent_temperature: -2.3, relative_humidity_2m: 70, weather_code: 0, is_day: 1, time: '2026-11-29T14:15' };
test('zero degrees, clear code zero and local weather time are preserved', () => {
  assert.deepEqual(weatherView({ current }), { condition: 'clear', label: '晴', time: 'day', temperature: '0°', details: '体感 -2° · 湿度 70%', updated: '11/29 14:15 当地时间' });
});
test('WMO rain, snow, fog, storm and night map to supported scenes', () => {
  for (const [code, condition] of [[63, 'rain'], [75, 'snow'], [45, 'fog'], [95, 'storm'], [66, 'freezing-rain'], [86, 'flurries']]) assert.equal(weatherView({ current: { ...current, weather_code: code, is_day: 0 } }).condition, condition);
  assert.equal(weatherView({ current: { ...current, is_day: 0 } }).time, 'night');
});
test('incomplete and unknown data cannot produce invented weather', () => {
  for (const data of [{}, { current: { ...current, temperature_2m: null } }, { current: { ...current, is_day: 2 } }, { current: { ...current, weather_code: 100 } }]) assert.throws(() => weatherView(data));
});
test('city coordinates are validated and optional labels do not repeat', () => {
  const city = { name: '北京', admin1: '北京', country: '中国', latitude: 39.9, longitude: 116.4 };
  assert.equal(validateCity(city), city);
  assert.equal(cityLabel(city), '北京 · 中国');
  for (const invalid of [null, { ...city, longitude: 181 }, { ...city, latitude: null }]) assert.throws(() => validateCity(invalid));
});
