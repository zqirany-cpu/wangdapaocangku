# 首页档期日历验收

日期：2026-12-12。

首页：http://127.0.0.1:4321/ 。后台：http://127.0.0.1:4311/#schedule 。

## 使用与数据规则

保留原档期条的位置、尺寸、半月条形样式和桌面编辑行为。浏览模式可点击或按Enter/空格打开中心日历，桌面编辑模式不触发日历。日历支持前后月、月份输入、今天高亮，点击、键盘聚焦或鼠标悬停日期可在详情区查看完整标签及备注。Esc、遮罩和关闭按钮均先执行退出动画，减少动态效果设置下直接关闭。

仍使用content/schedule.json，不新增数据库。每个月可选增加days字段，旧数据不用迁移：

```json
{
  "id": "december",
  "status": "published",
  "month": "2026-12",
  "firstStatus": "busy",
  "secondStatus": "free",
  "days": [
    {
      "date": "2026-12-18",
      "availability": "queued",
      "tags": ["试妆", "待确认"],
      "note": "下午确认需求后排单"
    }
  ]
}
```

单日availability可为free（可约）、busy（已满）、queued（排单中）、unset（未排）；省略则继承当月半月状态。1—15日为上半月，16日至月底为下半月。只有标签或备注也可保存。最多6个标签，每个24字；备注最多2000字。拒绝无效日期、跨月日期和重复日期。

日期设置优先于半月设置。首页摘要按实际日期状态汇总：半月内全部相同则显示该状态，混合时显示排单中。后台原半月条继续编辑继承基准，新区域编辑具体日期。删除日期设置后恢复继承。后台未发布的月份不会公开；日期标签与备注明确作为公开内容，历史first/second任务描述仍不公开。

## 同步与节日

- 读取后台原接口GET /api/modules/schedule；保存仍使用PUT /api/editor/schedule-window，并保留原始版本校验及排期/外观同时保存机制。
- 前台新增GET /schedule-calendar.json，仅返回公开schedule和已保存的startMonth，不暴露管理接口。
- 可见首页每2秒自动读取一次，并在重新聚焦时刷新。摘要和已打开日历共用同一状态。后台标签页保存后，切回首页会自动同步；隐藏首页不持续轮询。请求失败时保留上次数据并在日历显示同步错误。
- 当前本地开发服务动态读取文件。现有生产站点是静态构建，公开部署更新仍须重新构建/发布；本次未进行发布。
- 使用MIT开源库6tail/lunar-typescript 1.8.8（https://github.com/6tail/lunar-typescript），本地计算公历、传统节日、节气和常见纪念日。休/班来自库内年度调休表；未收录的年份明确提示，不将普通周末冒充法定调休。实际验证2026年春节、端午、国庆及2027年春节。日历操作范围1901—2100年。

## 文件清单

新增：

- apps/site/src/components/ScheduleCalendar.tsx
- apps/site/src/styles/schedule-calendar.css
- apps/site/src/lib/schedule-calendar.ts
- apps/site/src/pages/schedule-calendar.json.ts
- apps/admin/src/ScheduleDayEditor.tsx
- apps/site/tests/schedule-calendar.test.ts
- docs/SCHEDULE_CALENDAR_ACCEPTANCE.md

修改：

- packages/shared/src/schema.ts：单日数据验证。
- packages/shared/src/server.ts：公开日期设置，继续剔除历史任务描述。
- apps/site/src/components/DesignerDesk.tsx：入口、摘要汇总和自动同步。
- apps/site/src/components/AvailabilityStrip.tsx：兼容排单中状态文字。
- apps/site/src/lib/planner.ts：上海日期与摘要类型。
- apps/site/astro.config.mjs：本地动态公开数据路由。
- apps/admin/src/ScheduleEditor.tsx：接入日期编辑区域。
- apps/site/package.json、package-lock.json：锁定日历库版本。
- apps/local-server/tests/experience.test.ts：日期持久化、公开筛选、冲突保存及删除回归测试。

正式档期数据未预置演示标记。联调新增后已删除临时记录，content/schedule.json和content/experience.json与测试前备份哈希完全一致。

## 验证步骤与结果

1. 打开首页，点击档期条；检查月份、当天高亮、状态，使用前后月及今天按钮。
2. 直接输入2026-02，检查17日春节及休标记；切换2026-06和2026-10查看端午和国庆。
3. 后台选择日期，选择排单中，填写标签和备注，点应用当日设置，再点保存排期。
4. 保持首页不手动刷新，切回首页查看对应日期的圆点、标签及全文备注，摘要同一半月应变为排单中。
5. 后台删除当日设置并保存；前台该日恢复半月状态，摘要同时恢复。
6. 分别测试Esc、遮罩、关闭按钮。桌面编辑模式下点击档期只执行桌面编辑，不打开日历。

11项相关自动测试通过；覆盖半月继承、覆盖、混合汇总、删除、隐藏月份、日期校验、闰年、跨年、上海时间、节日和保存冲突。全项目类型检查通过，存在7条原DesignerDesk未使用内容提示。前后台构建通过，保留现有包体积提示。

浏览器已实际验证后台新增/删除、前台无手动刷新同步、备注全文、摘要一致、月切换、今天高亮、春节及三种关闭方式。窄窗口横向溢出已修复并以clientWidth=scrollWidth验证；短窗口允许日历整体纵向滚动。浏览器控制台无错误。内置浏览器的桌面尺寸覆盖未生效，因此未把桌面宽屏截图记作实际验收证据。

额外运行的共享content测试有4项资源清单旧断言失败，实际差异为此前已加入的信封及贴纸默认资源，本次未修改这些无关测试或资源逻辑。
