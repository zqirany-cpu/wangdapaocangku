export type WeatherRegion = { id: string; parentId: string; level: 0 | 1 | 2; name: string; shortName: string; pinyin: string; initials: string; latitude: number | null; longitude: number | null };
const normalized = (value: string) => value.toLowerCase().replace(/[\s'’-]/g, '');
export function matchWeatherRegions(regions: WeatherRegion[], query: string) {
  const text = normalized(query.trim());
  if (!text) return [];
  return regions.map(region => {
    const fields = [region.name, region.shortName, region.pinyin, region.initials].map(normalized);
    const rank = fields.includes(text) ? 0 : fields.some(value => value.startsWith(text)) ? 1 : fields.some(value => value.includes(text)) ? 2 : 3;
    return { region, rank };
  }).filter(item => item.rank < 3).sort((a,b) => a.rank - b.rank || (a.region.level === 1 ? 0 : a.region.level === 0 ? 1 : 2) - (b.region.level === 1 ? 0 : b.region.level === 0 ? 1 : 2))
    .slice(0,40).map(item => item.region);
}
