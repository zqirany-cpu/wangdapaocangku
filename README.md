# 弧形黑胶专辑墙

参考用户提供的 Curved VHS Archive，保留纸张背景、蓝色文字、立体实体封套和柔和投影，改为方形 LP 专辑。

展示 13 张示意专辑：中央封面展开，两侧逐渐缩小并侧转。鼠标停在专辑墙左右两侧时连续浏览，以 requestAnimationFrame 按时间推进小数位置；封套的位置、深度、朝向和展开程度连续计算。速度随鼠标偏移从零连续增加到每秒 7.5 张，二次曲线增强边缘加速，35ms 时间常数跟随速度变化。移回中央或离开后以 180ms 的速度连续曲线停靠，到首尾自动停下。滑动期间暂停悬停抬起与指针倾斜，停稳后恢复。

滑动中按下会锁定该张专辑并冻结当前位置，指针捕获保证松开时仍选中原目标。移动超过 10px 或触发 pointercancel 时取消选取，鼠标点击不再重复触发原生 click。键盘、前后按钮保留，触摸设备支持纵向滚动和缩放，减少动态效果模式关闭悬停自动浏览与动效。

## 试听与播放

点击任一封面会居中、抽出黑胶并试听，再次点击该封面会收回并停止。试听期间暂停自动滑动，仍可点击其他封面或前后按钮换曲。下方按钮在试听期间显示“就这首了”，确认后从头正式播放，并显示原生音频暂停、音量与进度控制。正式播放不会因浏览封面中断；开始另一首试听时替换当前音频。始终只使用一个 HTMLAudioElement，快速收回、换曲会使旧播放请求失效，播放失败会显示重试提示。

13 张封面与专辑名称为视觉示意，目前共用一首示例音频《Gymnopédie No. 1》，不代表用户真实收藏，尚未接入音乐平台或歌词。每张专辑的 `audio` 字段可在收到真实曲目后替换。本地 HTML 已内嵌音频，可直接打开试听。

## 开源来源与图片

- 立体指针交互：[vanilla-tilt.js](https://github.com/micku7zu/vanilla-tilt.js)，MIT，本地 vendored；许可见 `dist/assets/LICENSE-vanilla-tilt.txt`。
- 圆盘图标采用 [Lucide](https://github.com/lucide-icons/lucide) 的 disc-3 图形，ISC。
- 示意海景：Unsplash，图片 URL 为 https://images.unsplash.com/photo-1475924156734-496f6cac6ec1 。
- 其他示意照片同样来自 Unsplash，原始图片 ID 为 photo-1470252649378-9c29740c9fa8、photo-1470770841072-f978cf4d019e、photo-1441974231531-c6227db76b6e、photo-1490750967868-88aa4486c946、photo-1500530855697-b586d89ba3ee、photo-1519608487953-e999c86e7455、photo-1518837695005-2083093ee35b。
- Cormorant Garamond 由 Google Fonts 加载，离线降级为 Georgia。
- 示例音频：Erik Satie《Gymnopédie No. 1》，Teknopazzo 演奏，CC0 1.0。来源及许可：https://commons.wikimedia.org/wiki/File:Gymnopedie_No._1..ogg 。使用该页面提供的 MP3 转码文件，本地保存为 `dist/assets/gymnopedie-1.mp3`。

用静态 HTTP 服务器提供 `dist` 目录即可预览。
