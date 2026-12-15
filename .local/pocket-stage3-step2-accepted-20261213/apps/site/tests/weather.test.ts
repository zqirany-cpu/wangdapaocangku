import assert from 'node:assert/strict';
import test from 'node:test';
import { describeWeather, fetchWeather } from '@folio/shared';

test('weather maps real WMO conditions to matching lightweight animations', () => {
  for (const [code, kind] of [[0, 'sun'], [2, 'cloud-sun'], [3, 'cloud'], [45, 'fog'], [61, 'rain'], [75, 'snow'], [95, 'storm']] as const) {
    assert.equal(describeWeather(code).kind, kind);
  }
  assert.equal(describeWeather(999).label, '天气未知');
});
test('weather requests only administrator coordinates and validates the current response', async t => {
  t.mock.method(globalThis, 'fetch', async (url: string | URL) => {
    const query = new URL(url);
    assert.equal(query.origin, 'https://api.open-meteo.com');
    assert.equal(query.searchParams.get('latitude'), '30.2741');
    assert.equal(query.searchParams.get('longitude'), '120.1551');
    assert.equal(query.searchParams.has('apikey'), false);
    return Response.json({ current: { temperature_2m: 17.4, weather_code: 61 } });
  });
  const reading = await fetchWeather(30.2741, 120.1551);
  assert.equal(reading.temperature, 17.4);
  assert.equal(reading.code, 61);
  assert(Date.now() - reading.fetchedAt < 1000);
});
test('weather propagates HTTP, malformed payload and network errors to the widget boundary', async t => {
  const mocked = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  await assert.rejects(fetchWeather(1, 2), /暂时不可用/);
  mocked.mock.mockImplementation(async () => Response.json({ current: { temperature_2m: null, weather_code: 0 } }));
  await assert.rejects(fetchWeather(1, 2), /无效数据/);
  mocked.mock.mockImplementation(async () => { throw new Error('offline'); });
  await assert.rejects(fetchWeather(1, 2), /offline/);
});
