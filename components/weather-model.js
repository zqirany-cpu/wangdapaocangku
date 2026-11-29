const conditions = new Map([
  [0, ['clear', '晴']], [1, ['clear', '晴间多云']], [2, ['cloudy', '多云']], [3, ['overcast', '阴']],
  [45, ['fog', '雾']], [48, ['fog', '雾凇']],
  [51, ['drizzle', '小毛毛雨']], [53, ['drizzle', '毛毛雨']], [55, ['drizzle', '浓毛毛雨']],
  [56, ['freezing-rain', '轻冻毛毛雨']], [57, ['freezing-rain', '冻毛毛雨']],
  [61, ['rain', '小雨']], [63, ['rain', '中雨']], [65, ['rain', '大雨']],
  [66, ['freezing-rain', '轻冻雨']], [67, ['freezing-rain', '冻雨']],
  [71, ['snow', '小雪']], [73, ['snow', '中雪']], [75, ['snow', '大雪']], [77, ['snow', '雪粒']],
  [80, ['showers', '小阵雨']], [81, ['showers', '阵雨']], [82, ['showers', '强阵雨']],
  [85, ['flurries', '阵雪']], [86, ['flurries', '强阵雪']],
  [95, ['storm', '雷雨']], [96, ['storm', '雷雨伴冰雹']], [99, ['storm', '强雷雨伴冰雹']]
]);

export function weatherView(data) {
  const { current } = data;
  if (!current || !['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'weather_code', 'is_day'].every(key => typeof current[key] === 'number' && Number.isFinite(current[key])) || ![0, 1].includes(current.is_day) || typeof current.time !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(current.time)) throw new Error('天气数据不完整，请稍后重试');
  const condition = conditions.get(current.weather_code);
  if (!condition) throw new Error('暂不支持这类天气状态');
  return {
    condition: condition[0], label: condition[1], time: current.is_day === 1 ? 'day' : 'night',
    temperature: `${Math.round(current.temperature_2m)}°`,
    details: `体感 ${Math.round(current.apparent_temperature)}° · 湿度 ${Math.round(current.relative_humidity_2m)}%`,
    updated: `${current.time.slice(5, 10).replace('-', '/')} ${current.time.slice(11, 16)} 当地时间`
  };
}

export function validateCity(city) {
  if (!city || typeof city.name !== 'string' || !city.name.trim() || !Number.isFinite(city.latitude) || !Number.isFinite(city.longitude) || Math.abs(city.latitude) > 90 || Math.abs(city.longitude) > 180) throw new Error('城市信息不完整，请重新选择');
  return city;
}

export function cityLabel(city) {
  return [...new Set([city.name, city.admin1, city.country].filter(value => typeof value === 'string' && value.length > 0))].join(' · ');
}
