/**
 * 把自己打好的 APK 分享给同一个 WiFi 下的手机。
 *
 * 用法：node tools/serve-apk.mjs [端口]
 * 默认读 release/ 里的第一个 .apk，也可以用环境变量 APK 指定路径。
 */
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const PORT = Number(process.argv[2] || process.env.PORT || 8899)

function lanIp() {
  if (process.env.HOST) return process.env.HOST
  const nets = os.networkInterfaces()
  for (const name of Object.keys(nets)) {
    for (const a of nets[name] || []) {
      if (a.family === 'IPv4' && !a.internal) return a.address
    }
  }
  return '127.0.0.1'
}

const HOST = lanIp()
const relDir = path.resolve('release')
let file = process.env.APK ? path.resolve(process.env.APK) : ''
if (!file && fs.existsSync(relDir)) {
  const apk = fs.readdirSync(relDir).find((f) => f.toLowerCase().endsWith('.apk'))
  if (apk) file = path.join(relDir, apk)
}
if (!file || !fs.existsSync(file)) {
  console.error('没找到 APK，先把包放进 release/ 或用 APK=路径 node tools/serve-apk.mjs')
  process.exit(1)
}
const fileName = path.basename(file)

const page = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>下载 ${fileName}</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(900px 600px at 20% -10%,#17406f,#06162b 70%);color:#eaf4ff;font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
.card{width:min(92vw,420px);padding:28px 22px;border-radius:26px;background:rgba(17,42,74,.78);border:1px solid rgba(160,198,255,.18);text-align:center}
h1{font-size:20px;margin:10px 0 6px;word-break:break-all}
p{color:#9db8d6;font-size:13px}
a{display:block;margin-top:18px;padding:14px;border-radius:16px;background:linear-gradient(135deg,#2b6ef2,#5aa9ff);color:#fff;text-decoration:none;font-weight:700}
</style></head>
<body><div class="card">
<h1>${fileName}</h1>
<p>点下面下载，装的时候允许「未知来源」。</p>
<a href="/${encodeURIComponent(fileName)}">下载 APK</a>
</div></body></html>`

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0])
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(page)
    return
  }
  if (path.basename(url) !== fileName) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('没有这个文件')
    return
  }
  const stat = fs.statSync(file)
  res.writeHead(200, {
    'Content-Type': 'application/vnd.android.package-archive',
    'Content-Length': String(stat.size),
    'Content-Disposition': `attachment; filename="app.apk"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Cache-Control': 'no-store',
  })
  if (req.method === 'HEAD') return res.end()
  fs.createReadStream(file).pipe(res)
})

server.listen(PORT, HOST, () => {
  console.log(`手机连同一个 WiFi，打开：http://${HOST}:${PORT}/`)
})
