# 跨电脑开发

本仓库包含网站源码、后台内容数据、图片、相机模型和开发备份。依赖、构建缓存、日志和环境密钥不纳入 Git。

新电脑安装 Git、Node.js 24.12 或更高版本和 npm 11，然后执行以下命令。

```sh
git clone https://github.com/zqirany-cpu/wangdapaocangku.git
cd wangdapaocangku
npm ci
npm run dev
```

另开终端执行 `npm run dev:admin`，前台端口4321，后台4311，管理API4310。

每次开始修改前运行 `git pull --ff-only`。修改并保存后台内容后执行 `git add -A`、`git commit -m "更新网站"` 和 `git push`。不要同时在两台电脑修改同一份数据。Git上传只同步提交的版本，不是文件实时同步。

自动发布已改为手动触发。模型授权仍需在公开部署前独立核对。
