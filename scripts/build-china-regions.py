"""Build the local picker from AreaCity's level-3 CSV and GCJ-02 centres.

Usage: python scripts/build-china-regions.py <directory of extracted CSVs>
Source release: xiangyuecn/AreaCity-JsSpider-StatsGov 2025.251231.260403.
Coordinate conversion follows wandergis/coordtransform (MIT); see data license.
"""
import csv
import json
import math
import pathlib
import sys

csv.field_size_limit(1000000000)
source = pathlib.Path(sys.argv[1])
root = pathlib.Path(__file__).resolve().parents[1]


def wgs84(lng, lat):
    if not (72.004 <= lng <= 137.8347 and .8293 <= lat <= 55.8271):
        return lat, lng
    x, y = lng - 105, lat - 35
    dlat = -100 + 2*x + 3*y + .2*y*y + .1*x*y + .2*math.sqrt(abs(x))
    dlng = 300 + x + 2*y + .1*x*x + .1*x*y + .1*math.sqrt(abs(x))
    dlat += (20*math.sin(6*x*math.pi) + 20*math.sin(2*x*math.pi))*2/3
    dlat += (20*math.sin(y*math.pi) + 40*math.sin(y/3*math.pi))*2/3
    dlat += (160*math.sin(y/12*math.pi) + 320*math.sin(y*math.pi/30))*2/3
    dlng += (20*math.sin(6*x*math.pi) + 20*math.sin(2*x*math.pi))*2/3
    dlng += (20*math.sin(x*math.pi) + 40*math.sin(x/3*math.pi))*2/3
    dlng += (150*math.sin(x/12*math.pi) + 300*math.sin(x/30*math.pi))*2/3
    rad = lat / 180 * math.pi
    magic = 1 - .00669342162296594323 * math.sin(rad)**2
    dlat = dlat*180 / ((6378245*(1-.00669342162296594323))/(magic*math.sqrt(magic))*math.pi)
    dlng = dlng*180 / (6378245/math.sqrt(magic)*math.cos(rad)*math.pi)
    return round(lat-dlat, 6), round(lng-dlng, 6)


with (source/'ok_geo.csv').open(encoding='utf-8-sig', newline='') as handle:
    centres = {row['id']: row['geo'] for row in csv.DictReader(handle)}
regions = []
with (source/'ok_data_level3.csv').open(encoding='utf-8-sig', newline='') as handle:
    for row in csv.DictReader(handle):
        if row['id'].startswith('91'):  # Overseas entries use the existing global search.
            continue
        point = centres.get(row['id'])
        latitude, longitude = None, None
        if point and point != 'EMPTY':
            lng, lat = map(float, point.split())
            latitude, longitude = wgs84(lng, lat)
        pinyin = row['pinyin'].replace(' ', '').lower()
        regions.append(dict(id=row['id'], parentId=row['pid'], level=int(row['deep']),
                            name=row['ext_name'], shortName=row['name'], pinyin=pinyin,
                            initials=''.join(word[0] for word in row['pinyin'].split()),
                            latitude=latitude, longitude=longitude))
assert len({row['id'] for row in regions}) == len(regions)
destination = root/'apps/local-server/src/data'
destination.mkdir(exist_ok=True)
(destination/'china-regions.json').write_text(json.dumps(regions, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')
print(json.dumps(dict(regions=len(regions), provinces=sum(r['level']==0 for r in regions),
                     withoutCoordinates=sum(r['latitude'] is None for r in regions))))
