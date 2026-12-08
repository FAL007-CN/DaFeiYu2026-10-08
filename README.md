<div align="center">

# 鲸鲸的小屋

**面向个人陪伴场景的纯客户端跨平台大语言模型聊天系统**

[![Vue](https://img.shields.io/badge/Vue-3.5-4FC08D?style=flat-square&logo=vuedotjs&logoColor=white)](https://vuejs.org/)
[![Vite](https://img.shields.io/badge/Vite-6.0-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Capacitor](https://img.shields.io/badge/Capacitor-6.2-119EFF?style=flat-square&logo=capacitor&logoColor=white)](https://capacitorjs.com/)
[![License](https://img.shields.io/badge/license-MIT-green?style=flat-square)](LICENSE)

</div>

---

## 📖 项目简介

**鲸鲸的小屋**是一个面向个人陪伴场景的跨平台聊天应用。用户可以自定义角色人设、对话称谓和头像，接入任意兼容 OpenAI Chat Completions 接口的大语言模型，并在浏览器或 Android 设备上使用。

项目采用纯客户端架构：

- 模型请求由设备直接发送到用户配置的接口；
- 聊天记录、长期记忆、日记和设置保存在设备本地；
- 支持浏览器流式响应和 Android 原生 HTTP 请求；
- 同一套 Vue 前端可构建为网页或 Android 安装包；
- 支持从旧 QQ 机器人目录迁移人设、记忆与日记。

应用不包含业务服务端，用户 API Key 及聊天数据不会上传到本项目自带服务器。

## ✨ 功能特性

| 模块 | 功能说明 |
| :--- | :--- |
| 💬 智能聊天 | 支持流式输出、推理过程展示、图片理解和中断取消 |
| 🎭 可配置人格 | 可编辑角色名称、称呼、生日、自我称谓和系统提示词 |
| 🧠 分层记忆 | 保留最近对话原文，并将旧记录压缩为长期记忆摘要 |
| 📔 每日日记 | 根据当前对话自动生成或手动生成每日日记 |
| 🕐 定时问候 | 支持早安、午安、晚安等多个定时问候时段 |
| 🐋 无聊雷达 | 按空闲时间主动发起聊天、追问或发送贴纸 |
| 🖼️ 图片聊天 | 支持选择图片并压缩后发送给视觉模型 |
| 🔔 原生通知 | Android 端支持问候、日记和主动互动通知 |
| 💾 数据迁移 | 支持导出备份、恢复备份、导入旧机器人 seed 数据 |
| 📱 双平台运行 | 同时支持浏览器运行和 Capacitor Android 打包 |

## 🧱 技术栈

| 层级 | 技术 |
| :--- | :--- |
| 前端框架 | Vue 3 |
| 路由 | Vue Router，Hash History |
| 开发构建 | Vite 6 |
| 开发语言 | TypeScript、Vue SFC、JavaScript |
| 移动画壳 | Capacitor 6 Android |
| 本地通知 | `@capacitor/local-notifications` |
| 原生 HTTP | Capacitor Http |
| 数据持久化 | 浏览器 `localStorage` |
| 模型协议 | OpenAI Chat Completions兼容接口 |

项目中不依赖后端数据库、ORM 或远程会话存储服务。核心数据以 JSON 格式保存在设备本地。

## 📂 目录结构

```text
.
├─ src/
│  ├─ App.vue             应用根组件与底部导航
│  ├─ main.ts             应用启动、数据初始化和调度器启动
│  ├─ router.ts           聊天、日记、记忆、设置等页面路由
│  ├─ components/         消息气泡、头像和导航栏组件
│  ├─ core/
│  │  ├─ llm.ts           OpenAI兼容接口、流式响应和模型列表
│  │  ├─ memory.ts        短期记录与长期记忆压缩
│  │  ├─ store.ts         localStorage 持久化与备份恢复
│  │  ├─ persona.ts       人格提示词与回复清洗
│  │  ├─ radar.ts         无聊雷达状态机
│  │  ├─ scheduler.ts     定时任务调度与应用状态监听
│  │  ├─ diary.ts         日记生成
│  │  ├─ greet.ts         定时问候
│  │  └─ notify.ts        原生和浏览器通知
│  ├─ pages/              聊天、日记、记忆、资料和设置页面
│  └─ styles/             全局主题与界面样式
├─ public/
│  ├─ bg/                 内置背景
│  ├─ seed/               首次启动 seed 数据
│  ├─ stickers/           聊天贴纸素材
│  └─ whale/              鲸鱼形象素材
├─ tools/
│  ├─ make-seed.mjs       从旧机器人目录生成 seed.json
│  ├─ make-stickers.mjs   贴纸资源生成工具
│  └─ serve-apk.mjs       局域网分发 APK
├─ download/              已构建 APK 文件
├─ capacitor.config.ts    Capacitor Android 配置
├─ package.json           项目脚本与依赖
└─ README.md
```

## 🚀 快速开始

### 环境要求

- Node.js ≥ 18
- npm ≥ 9
- 构建 Android 包：
  - JDK 17
  - Android SDK
  - Android `compileSdk 34`

### 浏览器运行

```bash
npm install
npm run dev
```

默认开发地址：

```text
http://127.0.0.1:5273/
```

首次启动时，应用会尝试读取：

```text
public/seed/seed.json
```

如果该文件不存在，则读取脱敏示例：

```text
public/seed/seed.example.json
```

启动后进入「小屋 → 接口」，填写：

| 配置项 | 示例 |
| :--- | :--- |
| Base URL | `https://api.deepseek.com` |
| API Key | `sk-...` |
| 模型 | `deepseek-chat` |

填写时需注意：

- Base URL 只填写域名时会自动补全 `/v1`；
- API Key 仅保存在设备本地；
- 浏览器模式可能受到接口 CORS 限制；
- Android 模式通过 Capacitor Http 绕过浏览器跨域限制。

### 类型检查与构建

```bash
npm run typecheck
npm run build
```

普通预览：

```bash
npm run preview
```

构建产物位于：

```text
dist/
```

## 📦 构建 Android 安装包

### 首次初始化

```bash
npm run build
npm run android:add
```

如果已经存在或手动创建了 Android 工程：

```bash
npm run android:sync
npm run android:open
```

或者直接执行 Capacitor 命令：

```bash
npx cap add android
npx cap copy android
```

然后在 Android 工程中构建：

```bash
cd android
./gradlew assembleRelease
```

Windows 下可以使用：

```powershell
cd android
.\gradlew.bat assembleRelease
```

Release APK 默认位于：

```text
android/app/build/outputs/apk/release/app-release.apk
```

项目的 Capacitor 配置包括：

- Android App ID：`com.jingjing.house`
- 应用名：`鲸鲸的小屋`
- 本地通知和应用图标配置
- Capacitor 原生 HTTP 支持

## 🧠 核心设计

### 分层记忆

短期记忆最多保存 120 条最近对话。聊天超过 40 条后，系统会在后台整理旧对话：

- 保留最近 20 条原文；
- 将更早的对话和已有摘要提交给模型；
- 将新摘要限制在 900 字以内；
- 摘要失败时保留原状态，并在下次触发时重试。

摘要中优先保留人物、称谓、喜好、约定、重要经历和未完成事项。

核心实现位于：

```text
src/core/memory.ts
src/core/persona.ts
```

### 无聊雷达

主动互动使用状态机管理：

```text
idle
  -> pinged
  -> pushed
  -> silent
```

默认配置：

| 参数 | 默认值 |
| :--- | :--- |
| 首次主动等待 | 30 分钟 |
| 等待抖动 | 0–6 分钟 |
| 首次追问间隔 | 30 分钟 |
| 贴纸延迟 | 2 分钟 |
| 每日主动上限 | 4 条 |
| 活跃时段 | 09:00–23:00 |
| 离线重置 | 6 小时 |

核心实现位于：

```text
src/core/radar.ts
src/core/scheduler.ts
```

### 模型接入

模型层同时支持：

- 浏览器端普通请求；
- 浏览器端 SSE 流式响应；
- Android 端 `CapacitorHttp`；
- 推理模型的 `reasoning_content` 输出；
- `GET /models` 模型列表；
- DeepSeek 账户余额查询；
- 自定义代理前缀；
- API Key 和 Base URL 自动清洗。

核心实现位于：

```text
src/core/llm.ts
```

### 本地持久化

应用使用下面的存储键保存全部状态：

```text
jingjing-house.data.v1
```

数据保存采用防抖机制，并在页面隐藏、卸载和定时器触发时写入本地。

支持：

- 深度合并旧版本数据；
- 导出完整备份；
- 从备份恢复；
- 导入 seed 数据；
- 清空全部记忆。

核心实现位于：

```text
src/core/store.ts
```

## 🔄 从旧机器人迁移

如果已有旧版 QQ 机器人目录，可以执行：

```bash
node tools/make-seed.mjs <机器人目录> <用户标识>
```

例如：

```bash
node tools/make-seed.mjs D:/QQ-bot/qq-bot 123456789
```

脚本会读取：

```text
<机器人目录>/config.json
<机器人目录>/memory/private_<用户标识>.json
<机器人目录>/../daybook/*.txt
```

并生成：

```text
public/seed/seed.json
```

迁移脚本位于：

```text
tools/make-seed.mjs
```

## 📱 局域网分享 APK

构建 APK 后，可以放进项目的 `release/` 目录，然后运行：

```bash
node tools/serve-apk.mjs
```

指定端口：

```bash
node tools/serve-apk.mjs 8899
```

也可以指定 APK 路径：

```bash
APK=/path/to/app.apk node tools/serve-apk.mjs
```

脚本启动后会在终端打印局域网地址，手机连接同一 WiFi 后即可下载。

核心实现位于：

```text
tools/serve-apk.mjs
```

## 🔒 数据与安全说明

这是一个纯客户端应用，因此：

- 聊天记录保存在设备本地；
- API Key 使用明文保存在 `localStorage`；
- 模型请求直接发送到用户配置的接口；
- 应用无法跨设备自动同步数据；
- 同设备上的其他应用或脚本可能读取本地存储；
- 应用被系统强制退出后，定时任务和主动互动可能无法继续运行；
- 分享设备或安装不可信代码时存在数据泄露风险。

建议不要在共享设备上保存长期有效的 API Key。API Key 应使用相应平台提供的使用限额、域名限制和服务端代理能力进一步保护。

## ⚠️ 已知限制

1. 浏览器模式可能受到第三方接口 CORS 限制。
2. 后台定时任务受移动操作系统保活机制限制。
3. 当前数据采用本地存储，不支持多设备同步。
4. 长期记忆压缩会丢失未保留的聊天细节。
5. 无聊雷达采用固定状态机，不具备自适应策略学习能力。
6. API Key 和聊天数据以明文形式保存在设备本地。
7. 应用面向个人使用，没有多租户隔离能力。
8. 长上下文、图片数据和大量对话可能受到浏览器存储配额限制。

## 🗺️ 后续方向

- 增加跨设备端到端加密同步；
- 增加更细粒度的 API Key 权限提示；
- 支持更多本地存储后端；
- 增加数据导入导出页面；
- 增加记忆摘要质量评估；
- 增加自动化测试；
- 增加 PWA 安装与离线能力；
- 增强 Android 后台任务保活与通知策略。

## 📄 许可证

本项目采用 [MIT License](LICENSE)。

## 🤝 联系与反馈

欢迎通过 GitHub Issues 提交：

- Bug 反馈；
- 新功能建议；
- 模型接口兼容问题；
- Android 打包问题；
- 数据迁移或持久化问题。
