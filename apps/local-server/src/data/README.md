# 国内地区选择数据

来源：[AreaCity-JsSpider-StatsGov](https://github.com/xiangyuecn/AreaCity-JsSpider-StatsGov)，发布版本 `2025.251231.260403`，说明为 2026-04-03 采集。

使用公开三级 `ok_data_level3.csv` 的名称、父级和拼音，以及 `ok_geo.csv` 的城市中心点；不包含边界多边形、乡镇付费数据或原始压缩包。移除源中的国外占位记录，海外选择继续使用现有 Open-Meteo 城市搜索。

当前本地快照有 3,635 条、34 个省级入口，其中 378 条按源数据没有中心坐标，显式保留 null，后台提示高级手动坐标或海外检索，不伪造中心位置。行政区划和坐标来自第三方采集快照，不保证未来区划变动自动同步。

源中心点为 GCJ-02。构建脚本参考 MIT 的 [wandergis/coordtransform](https://github.com/wandergis/coordtransform) 转为近似 WGS84 后供天气 API 使用；此精度用于城市天气，不用于测绘。原始许可及转换代码许可保留在 `china-regions-LICENSE.txt`。

复现：下载上述 GitHub release 的 `ok_data_level3-4.csv.7z` 和 `ok_geo.csv.7z`，解压后运行 `python scripts/build-china-regions.py <CSV目录>`。生成 JSON 只由本机管理 API 提供，不进入公开静态站点。

Open-Meteo 天气数据与托管 API 的许可不同：数据 CC BY 4.0 需署名；免费托管接口限非商业，且有每日 10,000、每小时 5,000、每分钟 600 次调用上限。个人非商业站适用；商业推广或广告用途不能据此承诺免费。来源：[使用条款](https://open-meteo.com/en/terms)，核对日期 2026-12-03。
