# 弧形黑胶专辑墙

参考用户提供的 Curved VHS Archive，保留纸张背景、蓝色文字、立体实体封套和柔和投影，改为方形 LP 专辑。

展示 13 张示意专辑：中央封面展开，两侧逐渐缩小并侧转。鼠标停在专辑墙左右两侧时连续浏览，以 requestAnimationFrame 按时间推进小数位置；封套的位置、深度、朝向和展开程度连续计算。速度随鼠标偏移从零连续增加到每秒 7.5 张，二次曲线增强边缘加速，35ms 时间常数跟随速度变化。移回中央或离开后以 180ms 的速度连续曲线停靠，到首尾自动停下。滑动期间暂停悬停抬起与指针倾斜，停稳后恢复。

滑动中按下会锁定该张专辑并冻结当前位置，指针捕获保证松开时仍选中原目标。移动超过 10px 或触发 pointercancel 时取消选取，鼠标点击不再重复触发原生 click。选取后需明确移动鼠标或离开再进入才继续自动滑动。键盘、前后按钮和静止时抽出、收回黑胶保留。触摸设备支持纵向滚动和缩放，减少动态效果模式关闭悬停自动浏览与动效。封面、标题为示意，不包含真实音频、歌词或音乐平台连接。

## 开源来源与图片

- 立体指针交互：[vanilla-tilt.js](https://github.com/micku7zu/vanilla-tilt.js)，MIT，本地 vendored；许可见 `dist/assets/LICENSE-vanilla-tilt.txt`。
- 圆盘图标采用 [Lucide](https://github.com/lucide-icons/lucide) 的 disc-3 图形，ISC。
- 示意海景：Unsplash，图片 URL 为 https://images.unsplash.com/photo-1475924156734-496f6cac6ec1 。
- 其他示意照片同样来自 Unsplash，原始图片 ID 为 photo-1470252649378-9c29740c9fa8、photo-1470770841072-f978cf4d019e、photo-1441974231531-c6227db76b6e、photo-1490750967868-88aa4486c946、photo-1500530855697-b586d89ba3ee、photo-1519608487953-e999c86e7455、photo-1518837695005-2083093ee35b。
- Cormorant Garamond 由 Google Fonts 加载，离线降级为 Georgia。

用静态 HTTP 服务器提供 `dist` 目录即可预览。
