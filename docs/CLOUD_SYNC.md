# 云端 GitHub 与跨电脑同步

仓库：<https://github.com/zqirany-cpu/wangdapaocangku>（公开）

这是主人 GitHub 账号（zqirany-cpu）上的云端仓库：网站源码、后台内容数据、图片、相机模型、开发备份，以及大家的共用资料都同步到这里。依赖、构建缓存、日志和环境密钥不纳入 Git。

## 分支规则

- `main`：定稿、可直接使用的内容。已经确定要上传的资料和改好的网站内容，直接提交并推送到 `main`。网站发布以 `main` 为准。
- `experiment`：实验分支。还没做完、暂时不想公开或还没确定是否上传的内容，先提交并推送到这里；做完并确认没问题后，再合并到 `main`。
- 其他功能分支（如 `diary-home-spiral`、`shanye-polaroid-album` 等）：从 `main` 或 `experiment` 拉出，完成后合并到 `main`。
- 本仓库是公开的：写进 Git 的内容任何人都能看到。不要提交密码、token、密钥、邮箱、电话、住址等隐私，也不要提交暂时不想公开的资料。

## 大家的资料放哪里

- `shared/`：共用资料（文档、素材、项目资料等）。按项目或成员建子文件夹，例如 `shared/网站改版/`；写法见 [shared/README.md](../shared/README.md)。
- 网站源码继续在仓库根目录维护。

## 上传步骤（本机）

本机已安装便携版 Git：`C:\Users\21136\Tools\PortableGit\cmd\git.exe`，并已加入用户 PATH（新开终端后可直接使用 `git`）。本机 Windows 凭据管理器里已保存 GitHub 账号 zqirany-cpu 的仓库凭据，可直接 clone / push；不要把 token 写到任何文件或聊天里。

```sh
git clone https://github.com/zqirany-cpu/wangdapaocangku.git
cd wangdapaocangku
git pull --ff-only
```

首次提交前配置自己的提交身份（不要用主人的邮箱）：

```sh
git config user.name "你的名字"
git config user.email "你的名字@users.noreply.github.com"
```

放资料或改文件后：

```sh
# 已定稿、直接上传到 main
git add -A
git commit -m "说明改了什么"
git push origin main

# 未定稿、先放实验分支
git switch experiment
git add -A
git commit -m "说明改了什么"
git push origin experiment

# 做完并确认后，把 experiment 合并到 main
git switch main
git pull --ff-only
git merge experiment
git push origin main
```

每次开始修改前先 `git pull --ff-only`。不要同时在两台电脑修改同一份数据。Git 上传只同步提交的版本，不是文件实时同步。

## 其他人怎么接入

- 只是查看或克隆：仓库是公开的，直接打开或 clone 上面的链接即可。
- 需要往里上传：请主人在 GitHub 仓库的 Settings → Collaborators 里添加对方的 GitHub 账号，对方接受邀请后按上面的步骤操作。

## 新电脑跑网站

新电脑安装 Git、Node.js 24.12 或更高版本和 npm 11，然后执行：

```sh
git clone https://github.com/zqirany-cpu/wangdapaocangku.git
cd wangdapaocangku
npm ci
npm run dev
```

另开终端执行 `npm run dev:admin`，前台端口 4321，后台 4311，管理 API 4310。

自动发布已改为手动触发。模型授权仍需在公开部署前独立核对。
