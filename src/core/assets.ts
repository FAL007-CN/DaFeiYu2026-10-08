export interface BuiltinAsset {
  key: string
  name: string
  file: string
}

export const BACKGROUNDS: BuiltinAsset[] = [
  { key: 'bg-deep', name: '深海小屋', file: 'bg/bg-deep.svg' },
  { key: 'bg-sakura', name: '樱花海', file: 'bg/bg-sakura.svg' },
  { key: 'bg-night', name: '星夜海', file: 'bg/bg-night.svg' },
]

export const AVATARS: BuiltinAsset[] = [
  { key: 'whale-default', name: '鲸鲸', file: 'whale/avatar.png' },
  { key: 'user-default', name: '默认头像', file: 'whale/user.svg' },
]

export const STICKER_FILES: Record<string, string> = {
  happy: 'stickers/happy.svg',
  speechless: 'stickers/speechless.svg',
  coy: 'stickers/coy.svg',
  tired: 'stickers/tired.svg',
  blank: 'stickers/blank.svg',
  night: 'stickers/night.svg',
  fish: 'stickers/fish.svg',
  sad: 'stickers/sad.svg',
}

function baseUrl(file: string): string {
  return new URL(file, document.baseURI).toString()
}

export function assetUrl(keyOrData: string, kind: 'bg' | 'avatar' | 'sticker' = 'bg'): string {
  if (!keyOrData) return ''
  if (keyOrData.startsWith('data:') || keyOrData.startsWith('blob:')) return keyOrData
  if (kind === 'sticker') {
    const f = STICKER_FILES[keyOrData]
    return f ? baseUrl(f) : ''
  }
  if (kind === 'avatar') {
    const a = AVATARS.find((x) => x.key === keyOrData)
    return a ? baseUrl(a.file) : keyOrData
  }
  const b = BACKGROUNDS.find((x) => x.key === keyOrData)
  return b ? baseUrl(b.file) : keyOrData
}

export function stickerFile(key: string): string {
  return assetUrl(key, 'sticker')
}
