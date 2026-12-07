# 鲸鲸的小屋

一个能自己跑的鲸鱼娘聊天小屋。填上任意 **OpenAI 兼容** 的 API Key 就能聊天，带长期记忆、每天写日记、定时早晚安，还有一个"没人理就自己找你"的无聊雷达。

浏览器和 Android 共用一套代码：网页直接开，安卓用 Capacitor 打包成 APK。

## 功能

- **聊天**：流式输出、思考过程折叠、发图片（视觉模型）、情绪贴纸、称呼保险丝
- **人设**：完整 system prompt 可改，名字 / 称呼 / 自称 / 生日都能调，带一键恢复默认
- **记忆**：自动把老对话压成长期摘要，支持查看、编辑、导入旧机器人记忆、导出
- **日记**：每天 19:00 用模型写一篇第一人称日记，也可以手动现写，可导出 txt
- **早晚安**：08:00 / 12:00 / 19:30，时间可改，有补发窗口和通知
- **无聊雷达**：待机 → 主动一句 → 追问 → 贴纸 → 静默，带每日上限和免打扰时段
- **在线状态**：在线 / 挂机 / 离线，雷达只在活着的时候跑
- **外观**：深海 / 樱花两套配色，奶白 / 玻璃两种气泡，头像和聊天背景可换

## 快速开始

```bash
npm install
npm run dev
```

打开 `http://127.0.0.1:5273/`，进「小屋 → 接口」填：

| 项 | 例子 |
| --- | --- |
| Base URL | `https://api.deepseek.com`（会自动补 `/v1`） |
| API Key | `sk-...` |
| 模型 | `deepseek-chat`，推理模型可填 `deepseek-reasoner` |

点「测试连接」，能回话就成了。

## 浏览器跨域

浏览器直连大模型接口时，有些厂商不允许跨域，会提示「连不上接口」。两个办法：

1. 用安卓版（走原生 HTTP，没有这个问题）
2. 起个本地代理，在小屋 → 接口 → 跨域代理里填 `http://127.0.0.1:8787/`

代理脚本（Node，20 行）：

```js
// proxy.mjs  运行：node proxy.mjs
import http from 'node:http'
http.createServer(async (req, res) => {
  const target = 'https://' + req.url.replace(/^\//, '')
  const chunks = []
  for await (const c of req) chunks.push(c)
  const r = await fetch(target, {
    method: req.method,
    headers: { ...req.headers, host: new URL(target).host },
    body: chunks.length ? Buffer.concat(chunks) : undefined,
  })
  res.writeHead(r.status, Object.fromEntries(r.headers))
  res.end(Buffer.from(await r.arrayBuffer()))
}).listen(8787, '127.0.0.1')
```

## 人设与记忆

首次启动会读 `public/seed/seed.json`，没有就退到 `public/seed/seed.example.json`。

- `seed.example.json` 是脱敏的示例：一段人设、6 轮对话、2 篇日记
- 想用自己的数据：把文件复制成 `public/seed/seed.json` 再改（这个文件已被 `.gitignore` 忽略，不会误传）
- 从旧 QQ 机器人迁移：`node tools/make-seed.mjs <机器人目录> <主人QQ号>`，会读 `config.json`、`memory/private_<QQ>.json` 和 `daybook/*.txt`

长期记忆超过 40 条对话会自动压缩成摘要，上限 900 字。

## 定时与后台

- App 在前台 / 后台没被杀：问候、日记、雷达按点跑，会弹通知
- 完全划掉 App：安卓不允许后台跑 JS，只能收到预先排好的固定通知；模型现写要等下次打开
- 通知权限在聊天页状态面板或「小屋 → 定时」里开

## 打包安卓 APK

```bash
# 1. 构建前端
npm run build

# 2. 生成安卓工程（第一次）
npx cap add android

# 3. 同步网页资源
npx cap copy android

# 4. 打包，需要 JDK 17
cd android
JAVA_HOME=/path/to/jdk-17 ./gradlew assembleRelease
```

产物：`android/app/build/outputs/apk/release/app-release.apk`

几个容易踩的点：

- 用 JDK 17，Gradle 8.2.1 / AGP 8.2.1 不支持更高的 JDK
- 工程放在中文路径下时，在 `android/gradle.properties` 加 `android.overridePathCheck=true`
- 如果在国内网络下 Gradle 报证书错误，构建时加 `-Djavax.net.ssl.trustStoreType=WINDOWS-ROOT`
- `npx cap sync` 偶尔会卡在删目录上，改用 `npx cap copy` 更稳
- 图标和启动图在 `android/app/src/main/res/`：替换 `mipmap-*/ic_launcher*.png` 和各密度 `splash.png`，自适应图标的前景是 `ic_launcher_foreground.png`

## 目录

```
src/
  core/        API 客户端、人设、记忆、日记、问候、雷达、调度、存储
  pages/       聊天 / 日记 / 记忆 / 小屋 / 我的资料
  components/  气泡、头像、底部导航
  styles/      主题变量和通用样式
public/
  bg/          聊天背景（SVG）
  stickers/    Q 版贴纸
  seed/        示例人设和记忆
tools/
  make-seed.mjs      从旧机器人导入人设/记忆/日记
  make-stickers.mjs  生成 8 张贴纸
  serve-apk.mjs      局域网内分享 APK
```

## 已知限制

- Key 存在设备本地（localStorage），明文，别把手机随便借人
- 换设备用「小屋 → 数据 → 导出备份」搬家
- 完全杀掉 App 后定时任务只剩固定通知
- 浏览器端受 CORS 限制，安卓端不受

## License

MIT
