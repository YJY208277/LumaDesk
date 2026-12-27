# LumaDesk · 栖光学习台

一个本地优先的桌面学习工作台：专注计时、每日签到、任务清单、知识笔记、思维导图、流程图、间隔重复闪卡、倒数日、习惯与饮水记录，全都收在一张安静的书桌里。

![LumaDesk 预览](preview.jpg)

- **纯本地**：不登录、不联网、不依赖任何第三方服务，数据保存在本机。
- **离线可用**：音频由 Web Audio 实时合成，不打包大体积音乐文件。
- **可用键盘操作**：`Ctrl + K` 打开全局搜索；专注页空格开始/暂停；闪卡复习用空格翻面，`1 / 2 / 3` 评分。
- **Windows 桌面端**：Electron 无边框窗口，支持最小化、最大化、全屏，以及系统通知。

## 快速开始

```powershell
# 在项目根目录运行
# 浏览器预览（http://127.0.0.1:4173）
npm run web

# 用本机 Electron 运行时启动桌面端
npm start

# 打包便携文件夹到 release/LumaDesk（内含启动器）
npm run build
```

打包完成后，**推荐双击 `release/LumaDesk/Start LumaDesk.cmd` 启动**。启动器会：

- 清掉可能干扰 Electron 的 `ELECTRON_RUN_AS_NODE` / `NODE_OPTIONS` 环境变量；
- 使用程序同级 `profile` 目录保存浏览器配置；
- 以 `--no-sandbox` 兼容模式启动（本应用只加载本地内容，不访问远程页面）。

普通桌面环境中也可以直接双击 `LumaDesk.exe`；如果无窗口或闪退，请改用 `Start LumaDesk.cmd`。

打包脚本会按顺序寻找 Electron 运行时：

1. 环境变量 `LUMA_ELECTRON_DIR` 指定的已解压 Electron 目录
2. `node_modules/electron/dist`
3. `%USERPROFILE%\.dsh\electron`（当前机器已有）

也可以设置 `LUMA_ELECTRON_EXE` 直接指定运行时可执行文件。仓库不包含 Electron 二进制；如果本机没有，可先在项目根目录执行 `npm install --save-dev electron`，生成 `node_modules/electron/dist` 后即可使用 `npm start` / `npm run build`。

便携版下载见 [Releases](https://github.com/YJY208277/LumaDesk/releases)。

## 页面

| 页面 | 能做什么 |
| --- | --- |
| 工作台首页 | 查看今日专注、连续签到、任务进度与最近笔记，快速开始专注 |
| 专注空间 | 整窗沉浸式全屏场景（侧栏与标题栏自动收起；开始专注后倒计时会显示在场景中的笔记本屏幕上，工具栏和悬浮计时卡自动淡出，移动鼠标或按空格唤回），四套场景、专注/短休/长休/正计时、程序合成雨声/篝火/海潮/风声与音乐、任务标签，支持一键系统全屏 |
| 待办与完成度 | 优先级、分类、截止日期、子步骤、搜索筛选，逐项勾选完成 |
| 签到打卡 | 记录每日心情和一句话，查看连续天数、月历与全年热力图 |
| 知识笔记 | 文件夹、收藏、搜索、富文本编辑、待办清单、引用、代码、标签与自动大纲 |
| 思维导图 | 放射状节点编辑，支持增删分支、改色、缩放与标题编辑 |
| 流程图 | 开始/处理/判断/结束节点、拖拽移动、连线、标签与缩放 |
| 闪卡复习 | 卡组与卡片管理、翻转自测、间隔重复评分、学习进度 |
| 倒数日 | 重要日期倒计时、置顶、颜色与到期状态 |
| 习惯与饮水 | 每日习惯打卡、连续天数、热门习惯、饮水目标与最近七天柱状图 |
| 插件中心 | 模块开关、专注扩展开关、AI 插件工作台提示词生成 |
| 设置与备份 | 主题色、专注场景、专注时长、声音、通知、导入导出与数据文件夹 |

## 数据与备份

- **首次打开为空白工作台**：不会预置任务、笔记、签到、专注或习惯记录，所有数据都来自你的实际操作
- **桌面端默认数据目录**：`文档\LumaDesk\data.json`（与启动器中的浏览器配置目录 `profile` 分开保存）
- **自动备份**：首次写入后每天备份一次到 `backups\data-YYYY-MM-DD.json`，最多保留 14 份
- **设置页**：可以手动导出 JSON 备份、导入备份、打开数据文件夹
- **浏览器预览**：使用 `localStorage`，刷新后数据仍在
- 环境变量 `LUMA_DATA_DIR` 可以改变桌面端数据目录（可用于测试）
- `LUMA_TEST_HIDDEN=1` 可隐藏窗口启动；`LUMA_DEBUG_PORT=9222` 可开启 Chromium 调试端口
- `LUMA_START_PAGE=focus` 可指定启动页面

## 技术结构

```
index.html              入口
server.mjs              本地静态预览服务
electron/main.cjs       桌面主进程（私有协议、数据读写、窗口控制、通知）
electron/preload.cjs    预加载桥
src/app.js              单页应用外壳、路由、全局搜索
src/store.js            状态管理与持久化
src/seed.js             空白初始状态、主题与专注场景
src/timer.js            番茄计时器
src/sound.js            程序合成环境声与音乐
src/ui.js               弹窗、通知与确认框
src/pages/*.js          12 个页面
src/styles/*.css        样式
scripts/build-portable.mjs  便携打包脚本
assets/scenes/          四套专注场景
```

没有运行时 npm 依赖；构建只依赖本机已有的 Electron 运行时。Linux / macOS 上打包脚本同样可用，按平台复制对应的 Electron 可执行文件。

## 专注空间

- 进入「专注空间」后，整个窗口成为场景：侧栏、标题栏和多余的装饰全部收起，照片铺满窗口。
- 顶部玻璃工具栏包含：返回工作台、日期、切换场景、专注音乐、系统全屏与窗口控制。无操作时它会自动淡出，移动鼠标即可唤回。
- 计时器固定在画面底部，支持专注 / 短休 / 长休 / 正计时。**点击开始或继续后，顶部栏与计时卡会一起淡出，只留下场景**；倒计时会落到场景里的笔记本屏幕上（窗边书房与山间露台），没有屏幕的场景则保留底部悬浮计时卡。暂停、重置、结束计时、切换模式或移动鼠标 / 按空格时，悬浮卡与顶部栏会重新出现。
- 「专注音乐」面板默认收起，打开后会从右侧浮出并把计时卡轻轻左移，不会遮挡主画面。
- 在「设置 → 外观与场景」中挑选的四套场景会同时用于专注空间和首页头图：窗边书房、山间露台、林间工作台、山景木屋。

## 素材来源

专注场景照片来自 [Pexels](https://www.pexels.com/license/)（免费使用）：

- 窗边书房：Claudio Mota，[照片 9930098](https://www.pexels.com/photo/desk-and-laptop-with-a-window-view-of-mountains-9930098/)
- 山间露台：Tatiana Syrikova，[照片 3975681](https://www.pexels.com/photo/laptop-with-blank-screen-and-cup-of-hot-drink-3975681/)
- 林间工作台：cottonbro studio，[照片 6636487](https://www.pexels.com/photo/photo-of-a-lamp-and-a-laptop-on-a-white-table-6636487/)
- 山景木屋：Joëlle S.，[照片 38264065](https://www.pexels.com/photo/scenic-view-from-lofoten-cabin-window-38264065/)

其余图标、界面与程序合成音频均为本地内容。
