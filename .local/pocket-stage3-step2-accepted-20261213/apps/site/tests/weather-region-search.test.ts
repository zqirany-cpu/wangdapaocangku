import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { matchWeatherRegions, type WeatherRegion } from '../../admin/src/weather-regions.ts';

test('weather region search matches Chinese, aliases, normalized pinyin and initials against the actual local dataset', async () => {
  const data = JSON.parse(await readFile(new URL('../../local-server/src/data/china-regions.json',import.meta.url),'utf8'));
  const regions: WeatherRegion[] = Array.isArray(data) ? data : data.regions;
  for (const query of ['广州','guangzhou','GUANG ZHOU','gz']) assert(matchWeatherRegions(regions,query).some(region => region.shortName === '广州' || region.name === '广州市'));
  assert.deepEqual(matchWeatherRegions(regions,''),[]);
  assert.deepEqual(matchWeatherRegions(regions,'不存在的行政地区abcdef'),[]);
  const missing = regions.find(region => region.latitude === null || region.longitude === null);
  assert(missing); assert(matchWeatherRegions(regions,missing.name).some(region=>region.id===missing.id));
  assert.equal(missing.latitude === null || missing.longitude === null,true);
});
