/**
 * 生成 8 张 Q 版鲸鱼娘贴纸（SVG）。
 * 运行：node tools/make-stickers.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.resolve(__dirname, '..', 'public', 'stickers')
fs.mkdirSync(OUT, { recursive: true })

const BODY = `
  <ellipse cx="100" cy="116" rx="70" ry="58" fill="#8fd6ff"/>
  <path d="M162 104c14-12 30-10 36 2-6 13-18 20-32 19z" fill="#6ec3f5"/>
  <path d="M100 58c-8-16-4-28 8-34 8 10 8 22 1 33" fill="#bdeaff"/>
  <ellipse cx="100" cy="132" rx="48" ry="34" fill="#eefaff"/>
  <path d="M60 74c-12 4-22 14-24 26 10 4 21 1 28-8" fill="#a9e2ff"/>
  <path d="M140 74c12 4 22 14 24 26-10 4-21 1-28-8" fill="#a9e2ff"/>
  <path d="M86 178c6 6 14 9 22 9s16-3 22-9" stroke="#5aa9e0" stroke-width="4" fill="none" stroke-linecap="round"/>
`

const BLUSH = `<ellipse cx="58" cy="126" rx="10" ry="6" fill="#ffb3c7" opacity=".75"/><ellipse cx="142" cy="126" rx="10" ry="6" fill="#ffb3c7" opacity=".75"/>`

function eyes(kind) {
  if (kind === 'happy')
    return `<path d="M66 108c4-7 14-7 18 0" stroke="#1c3f74" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M116 108c4-7 14-7 18 0" stroke="#1c3f74" stroke-width="5" fill="none" stroke-linecap="round"/>`
  if (kind === 'speechless')
    return `<path d="M64 110h22" stroke="#1c3f74" stroke-width="5" stroke-linecap="round"/><path d="M114 110h22" stroke="#1c3f74" stroke-width="5" stroke-linecap="round"/>`
  if (kind === 'coy')
    return `<path d="M64 110c5-6 15-6 20 0" stroke="#1c3f74" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M116 106c5 6 15 6 20 0" stroke="#1c3f74" stroke-width="5" fill="none" stroke-linecap="round"/>`
  if (kind === 'tired')
    return `<path d="M64 108c6 4 14 4 20 0" stroke="#1c3f74" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M116 108c6 4 14 4 20 0" stroke="#1c3f74" stroke-width="5" fill="none" stroke-linecap="round"/>`
  if (kind === 'blank')
    return `<circle cx="75" cy="108" r="7" fill="#1c3f74"/><circle cx="125" cy="108" r="7" fill="#1c3f74"/><circle cx="78" cy="105" r="2.4" fill="#fff"/><circle cx="128" cy="105" r="2.4" fill="#fff"/>`
  if (kind === 'night')
    return `<path d="M64 110c6 6 16 6 22 0" stroke="#1c3f74" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M114 110c6 6 16 6 22 0" stroke="#1c3f74" stroke-width="5" fill="none" stroke-linecap="round"/>`
  if (kind === 'fish')
    return `<path d="M68 108l6-8 6 8-6 8z" fill="#1c3f74"/><path d="M120 108l6-8 6 8-6 8z" fill="#1c3f74"/>`
  // sad
  return `<path d="M64 104c5 6 15 6 20 2" stroke="#1c3f74" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M116 106c5-4 15-4 20 2" stroke="#1c3f74" stroke-width="5" fill="none" stroke-linecap="round"/>`
}

function mouth(kind) {
  if (kind === 'happy') return `<path d="M92 128c5 8 11 8 16 0" stroke="#1c3f74" stroke-width="4" fill="none" stroke-linecap="round"/>`
  if (kind === 'speechless') return `<path d="M92 132h16" stroke="#1c3f74" stroke-width="4" stroke-linecap="round"/>`
  if (kind === 'coy') return `<ellipse cx="100" cy="132" rx="5" ry="4" fill="#1c3f74"/>`
  if (kind === 'tired') return `<path d="M92 132c4-4 8 4 12 0s8 4 12 0" stroke="#1c3f74" stroke-width="4" fill="none" stroke-linecap="round"/>`
  if (kind === 'blank') return `<ellipse cx="100" cy="132" rx="4" ry="5" fill="#1c3f74"/>`
  if (kind === 'night') return `<ellipse cx="100" cy="132" rx="5" ry="4" fill="#1c3f74"/>`
  if (kind === 'fish') return `<path d="M90 128c6 10 14 10 20 0" stroke="#1c3f74" stroke-width="4" fill="none" stroke-linecap="round"/>`
  return `<path d="M92 136c5-6 11-6 16 0" stroke="#1c3f74" stroke-width="4" fill="none" stroke-linecap="round"/>`
}

function deco(kind) {
  if (kind === 'happy')
    return `<path d="M168 44l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#ffe08a"/><path d="M40 62l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#ffd0e4"/>`
  if (kind === 'speechless')
    return `<path d="M154 62c6 8 6 14 0 18-6-4-6-10 0-18z" fill="#8be0ff"/><path d="M168 54c4 6 4 10 0 13-4-3-4-7 0-13z" fill="#8be0ff"/>`
  if (kind === 'coy')
    return `<path d="M158 52c8-8 18 0 10 8-4 4-8 6-10 8-2-2-6-4-10-8-8-8 2-16 10-8z" fill="#ff9ec7"/>`
  if (kind === 'tired')
    return `<text x="150" y="58" font-size="24" font-weight="700" fill="#9ec8f0">z</text><text x="166" y="40" font-size="18" font-weight="700" fill="#9ec8f0">z</text>`
  if (kind === 'blank')
    return `<circle cx="162" cy="60" r="9" fill="none" stroke="#bfe9ff" stroke-width="3" opacity=".8"/><circle cx="174" cy="42" r="5" fill="none" stroke="#bfe9ff" stroke-width="3" opacity=".6"/>`
  if (kind === 'night')
    return `<path d="M164 38a22 22 0 1 0 14 34 18 18 0 1 1-14-34z" fill="#ffe6a8"/><path d="M38 46l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#ffe6a8" opacity=".9"/>`
  if (kind === 'fish')
    return `<path d="M150 62c10-6 18-2 18 8 0 9-8 13-18 7l-8 6 2-13-2-13z" fill="#ffd07a"/><circle cx="160" cy="68" r="2" fill="#7a4a12"/>`
  return `<path d="M74 112c0 6 4 10 8 10s8-4 8-10c0 6-16 6-16 0z" fill="#8be0ff" opacity=".9"/>`
}

const NAMES = ['happy', 'speechless', 'coy', 'tired', 'blank', 'night', 'fish', 'sad']

for (const kind of NAMES) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
<g>
${BODY}
${BLUSH}
${eyes(kind)}
${mouth(kind)}
</g>
${deco(kind)}
</svg>
`
  fs.writeFileSync(path.join(OUT, kind + '.svg'), svg, 'utf8')
}
console.log('贴纸生成完成：', NAMES.join(', '))
