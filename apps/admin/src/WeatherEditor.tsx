import { useEffect, useMemo, useState } from 'react';
import { weatherSchema, type Weather } from '@folio/shared';
import WeatherWidget from '../../site/src/components/WeatherWidget';
import { request, useModule } from './editor-api';
import { matchWeatherRegions, type WeatherRegion as Region } from './weather-regions';
import './editor.css';
import './weather-editor.css';

type OverseasCity = { id: number; name: string; country?: string; admin1?: string; latitude: number; longitude: number };
export default function WeatherEditor() {
  const { value, setValue, save, saving, message, setMessage } = useModule<Weather | null>('weather');
  const [regions, setRegions] = useState<Region[]>([]), [regionError, setRegionError] = useState('');
  const [province, setProvince] = useState(''), [city, setCity] = useState(''), [district, setDistrict] = useState('');
  const [query, setQuery] = useState(''), [overseasQuery, setOverseasQuery] = useState(''), [overseas, setOverseas] = useState<OverseasCity[]>([]), [searching, setSearching] = useState(false);
  const byId = useMemo(() => new Map(regions.map(region => [region.id, region])), [regions]);
  const results = useMemo(() => matchWeatherRegions(regions, query), [regions, query]);
  useEffect(() => {
    const abort = new AbortController();
    request<{ regions: Region[] }>('/api/editor/china-regions', { signal: abort.signal }).then(body => setRegions(body.regions))
      .catch(error => { if (!abort.signal.aborted) setRegionError(String(error)); });
    return () => abort.abort();
  }, []);
  function selectPath(region: Region) {
    let parent: Region | undefined = region;
    const path: Region[] = [];
    while (parent) { path.push(parent); parent = byId.get(parent.parentId); }
    setProvince(path.find(item => item.level === 0)?.id ?? '');
    setCity(path.find(item => item.level === 1)?.id ?? '');
    setDistrict(path.find(item => item.level === 2)?.id ?? '');
  }
  useEffect(() => {
    if (!value || !regions.length) return;
    const region = value.regionId ? byId.get(value.regionId) : regions.find(item => item.level === 1 && (item.name === value.city || item.shortName === value.city));
    if (region) selectPath(region);
  }, [regions, value?.regionId]);
  function chooseRegion(region: Region) {
    selectPath(region);
    setValue(weatherSchema.parse({ ...(value ?? { id: 'weather', status: 'published' }), city: region.shortName, cityEnglish: region.pinyin,
      regionId: region.id, latitude: region.latitude === null ? undefined : region.latitude, longitude: region.longitude === null ? undefined : region.longitude }));
    setQuery(''); setMessage(region.latitude === null || region.longitude === null ? '该地区没有可靠坐标，请在高级设置中填写后保存。' : '');
  }
  function update(change: Partial<Weather>) { if (value) setValue({ ...value, ...change }); }
  async function searchOverseas() {
    if (!overseasQuery.trim()) return;
    setSearching(true); setMessage('');
    try { const body = await request<{ results: OverseasCity[] }>('/api/editor/cities?name=' + encodeURIComponent(overseasQuery.trim())); setOverseas(body.results); if (!body.results.length) setMessage('没有找到城市，可更换名称或使用高级坐标设置。'); }
    catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setSearching(false); }
  }
  if (value === undefined) return <p role="status">{message}</p>;
  const coordinateMissing = !value || value.latitude === undefined || value.longitude === undefined;
  return <section className="editor-form weather-editor"><p>城市由站主设置，不读取访客定位或 IP。</p>
    <div className="edit-fields"><label className="wide">搜索中国地区<input value={query} placeholder="中文、简称、拼音或首字母" onChange={event => setQuery(event.target.value)}/></label></div>
    {regionError && <p role="status">{regionError}</p>}
    {query.trim() && <div className="weather-region-results" role="group" aria-label="地区搜索结果">{results.length ? results.map(region => <button type="button" key={region.id} onClick={() => chooseRegion(region)}>
      {[byId.get(region.parentId)?.name, region.name].filter(Boolean).join(' · ')}</button>) : <p>没有匹配地区</p>}</div>}
    <div className="edit-fields"><label>省级地区<select aria-label="省级地区" value={province} onChange={event => { const region = byId.get(event.target.value); if (region) chooseRegion(region); else { setProvince(''); setCity(''); setDistrict(''); } }}><option value="">选择省份</option>{regions.filter(region => region.level === 0).map(region => <option key={region.id} value={region.id}>{region.name}</option>)}</select></label>
      <label>城市<select aria-label="城市" disabled={!province} value={city} onChange={event => { const region = byId.get(event.target.value); if (region) chooseRegion(region); else { setCity(''); setDistrict(''); } }}><option value="">选择城市</option>{regions.filter(region => region.level === 1 && region.parentId === province).map(region => <option key={region.id} value={region.id}>{region.name}</option>)}</select></label>
      <label>区县<select aria-label="区县" disabled={!city} value={district} onChange={event => { const region = byId.get(event.target.value); if (region) chooseRegion(region); else setDistrict(''); }}><option value="">可选择区县</option>{regions.filter(region => region.level === 2 && region.parentId === city).map(region => <option key={region.id} value={region.id}>{region.name}</option>)}</select></label>
      {value && <label>前台公开地名<input value={value.city} onChange={event => update({ city: event.target.value })}/></label>}
    </div>
    <details><summary>海外城市</summary><div className="weather-search"><label>城市名称<input value={overseasQuery} onChange={event => setOverseasQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void searchOverseas(); } }}/></label><button type="button" disabled={searching} onClick={() => void searchOverseas()}>{searching ? '查询中…' : '查找'}</button></div>
      {overseas.map(candidate => <button type="button" key={candidate.id} onClick={() => {
        setValue(weatherSchema.parse({ ...(value ?? { id: 'weather', status: 'published' }), city: candidate.name, cityEnglish: candidate.name, regionId: undefined, latitude: candidate.latitude, longitude: candidate.longitude }));
        setProvince(''); setCity(''); setDistrict(''); setOverseas([]);
      }}>{[candidate.name,candidate.admin1,candidate.country].filter(Boolean).join(' · ')}</button>)}
    </details>
    <details><summary>高级设置</summary>{!value ? <button type="button" onClick={() => setValue(weatherSchema.parse({ id: 'weather', status: 'published', city: '自定义地区', cityEnglish: '' }))}>使用自定义坐标</button> : <div className="edit-fields">
      <label>纬度<input type="number" min="-90" max="90" step="0.000001" value={value.latitude ?? ''} onChange={event => update({ latitude: event.target.value === '' ? undefined : event.target.valueAsNumber })}/></label>
      <label>经度<input type="number" min="-180" max="180" step="0.000001" value={value.longitude ?? ''} onChange={event => update({ longitude: event.target.value === '' ? undefined : event.target.valueAsNumber })}/></label>
      <label>英文地名（选填）<input value={value.cityEnglish} onChange={event => update({ cityEnglish: event.target.value })}/></label>
      <label>前台显示<select value={value.status} onChange={event => update({ status: event.target.value as Weather['status'] })}><option value="published">显示</option><option value="hidden">隐藏</option><option value="draft">草稿</option></select></label>
    </div>}</details>
    {value && <section className="editor-preview"><h2>天气预览</h2><WeatherWidget config={value}/></section>}
    {value && coordinateMissing && <p role="status">所选地区暂无可靠坐标，请在高级设置中补充经纬度。</p>}
    <div className="edit-toolbar"><button type="button" className="primary" disabled={saving || coordinateMissing || !value?.city.trim()} onClick={() => void save()}>保存天气</button><p role="status">{message}</p></div>
  </section>;
}
