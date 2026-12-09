import type { Masks } from './segmentation'

export type HairRetouch = {
  amount: number // 0 = tắt, 100 = áp dụng hoàn toàn
  hue: number // 0 đến 360
  saturation: number // 0 đến 100 (độ rực của màu mới)
  lightness: number // -50 đến 50 (dịch độ sáng)
}

export type SkinRetouch = {
  tone: number // -60 (tối hơn) đến 60 (sáng hơn)
  warmth: number // -20 (ngả đỏ) đến 20 (ngả vàng)
  saturation: number // -50 đến 50
  faceOnly: boolean // true = chỉ da mặt
}

export type Retouch = {
  hair: HairRetouch
  skin: SkinRetouch
  feather: number // làm mềm viền, 0 đến 10
}

export const defaultRetouch: Retouch = {
  hair: { amount: 0, hue: 30, saturation: 60, lightness: 0 },
  skin: { tone: 0, warmth: 0, saturation: 0, faceOnly: false },
  feather: 3,
}

export const HAIR_PRESETS = [
  { name: 'Đen', swatch: '#1a1a1a', hue: 0, saturation: 0, lightness: -40 },
  { name: 'Nâu', swatch: '#6b3e1f', hue: 28, saturation: 55, lightness: 8 },
  { name: 'Vàng', swatch: '#e6c15a', hue: 45, saturation: 75, lightness: 25 },
  { name: 'Cam', swatch: '#e2761b', hue: 20, saturation: 85, lightness: 15 },
  { name: 'Đỏ', swatch: '#c62828', hue: 0, saturation: 80, lightness: 12 },
  { name: 'Hồng', swatch: '#ec6fa8', hue: 330, saturation: 75, lightness: 22 },
  { name: 'Tím', swatch: '#8e44ad', hue: 275, saturation: 70, lightness: 15 },
  { name: 'Xanh dương', swatch: '#2a6fdb', hue: 215, saturation: 80, lightness: 15 },
  { name: 'Xanh lá', swatch: '#2e9e5b', hue: 130, saturation: 65, lightness: 12 },
  { name: 'Bạc', swatch: '#c9ccd1', hue: 0, saturation: 0, lightness: 35 },
]

export const SKIN_PRESETS = [
  { name: 'Gốc', tone: 0, warmth: 0, saturation: 0 },
  { name: 'Sáng hơn', tone: 30, warmth: 0, saturation: -10 },
  { name: 'Rám nắng', tone: -25, warmth: -3, saturation: 15 },
  { name: 'Nâu đậm', tone: -45, warmth: 0, saturation: 10 },
]

// ---------- Chuyển đổi màu RGB <-> HSL (ghi kết quả vào mảng out để tránh tạo mảng mới) ----------

function rgbToHsl(r: number, g: number, b: number, out: number[]) {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) {
    out[0] = 0
    out[1] = 0
    out[2] = l
    return
  }
  const s = d / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  h *= 60
  if (h < 0) h += 360
  out[0] = h
  out[1] = s
  out[2] = l
}

function hslToRgb(h: number, s: number, l: number, out: number[]) {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const hp = (((h % 360) + 360) % 360) / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  let r = 0
  let g = 0
  let b = 0
  if (hp < 1) {
    r = c
    g = x
  } else if (hp < 2) {
    r = x
    g = c
  } else if (hp < 3) {
    g = c
    b = x
  } else if (hp < 4) {
    g = x
    b = c
  } else if (hp < 5) {
    r = x
    b = c
  } else {
    r = c
    b = x
  }
  const m = l - c / 2
  out[0] = (r + m) * 255
  out[1] = (g + m) * 255
  out[2] = (b + m) * 255
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

// ---------- Mặt nạ mềm ----------

const softMaskCache = new WeakMap<HTMLCanvasElement, Map<string, Uint8ClampedArray>>()

// Phóng mặt nạ lên đúng kích thước ảnh và làm mờ viền, trả về mảng 0..255 cho từng điểm ảnh
function softMask(
  mask: HTMLCanvasElement,
  w: number,
  h: number,
  blurPx: number,
): Uint8ClampedArray {
  const cacheable = w * h <= 2_000_000 // chỉ nhớ bản xem trước, không nhớ bản xuất ảnh lớn
  const key = `${w}x${h}x${blurPx.toFixed(1)}`
  if (cacheable) {
    const hit = softMaskCache.get(mask)?.get(key)
    if (hit) return hit
  }

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  if (blurPx > 0.3) ctx.filter = `blur(${blurPx}px)`
  ctx.drawImage(mask, 0, 0, w, h)
  const data = ctx.getImageData(0, 0, w, h).data
  const out = new Uint8ClampedArray(w * h)
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3]

  if (cacheable) {
    let byKey = softMaskCache.get(mask)
    if (!byKey) {
      byKey = new Map()
      softMaskCache.set(mask, byKey)
    }
    if (byKey.size > 8) byKey.clear()
    byKey.set(key, out)
  }
  return out
}

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mask: HTMLCanvasElement,
  color: string,
) {
  const tinted = document.createElement('canvas')
  tinted.width = w
  tinted.height = h
  const tctx = tinted.getContext('2d')!
  tctx.fillStyle = color
  tctx.fillRect(0, 0, w, h)
  tctx.globalCompositeOperation = 'destination-in'
  tctx.drawImage(mask, 0, 0, w, h)
  ctx.globalAlpha = 0.55
  ctx.drawImage(tinted, 0, 0)
  ctx.globalAlpha = 1
}

// ---------- Áp dụng chỉnh sửa lên canvas ----------

export function applyRetouch(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  masks: Masks,
  retouch: Retouch,
  showMasks: boolean,
) {
  const { hair, skin } = retouch
  const hairOn = hair.amount > 0
  const skinOn = skin.tone !== 0 || skin.warmth !== 0 || skin.saturation !== 0

  if (hairOn || skinOn) {
    const blurPx = (retouch.feather * Math.max(w, h)) / 1000
    const imageData = ctx.getImageData(0, 0, w, h)
    const d = imageData.data

    const hairMask = hairOn ? softMask(masks.hair, w, h, blurPx) : null

    let skinMask: Uint8ClampedArray | null = null
    if (skinOn) {
      const face = softMask(masks.face, w, h, blurPx)
      if (skin.faceOnly) {
        skinMask = face
      } else {
        const body = softMask(masks.body, w, h, blurPx)
        skinMask = new Uint8ClampedArray(face.length)
        for (let i = 0; i < face.length; i++) skinMask[i] = Math.max(face[i], body[i])
      }
    }

    const hsl = [0, 0, 0]
    const rgb = [0, 0, 0]
    const hairS = hair.saturation / 100
    const hairL = hair.lightness / 100
    const hairAmount = hair.amount / 100
    const t = skin.tone / 100
    const satFactor = 1 + skin.saturation / 100

    for (let p = 0, i = 0; p < w * h; p++, i += 4) {
      const ha = hairMask ? hairMask[p] : 0
      const sa = skinMask ? skinMask[p] : 0
      if (ha === 0 && sa === 0) continue

      if (ha > 0) {
        rgbToHsl(d[i], d[i + 1], d[i + 2], hsl)
        hslToRgb(hair.hue, hairS, clamp01(hsl[2] + hairL), rgb)
        const a = (ha / 255) * hairAmount
        d[i] += (rgb[0] - d[i]) * a
        d[i + 1] += (rgb[1] - d[i + 1]) * a
        d[i + 2] += (rgb[2] - d[i + 2]) * a
      }

      if (sa > 0) {
        rgbToHsl(d[i], d[i + 1], d[i + 2], hsl)
        const l = t >= 0 ? hsl[2] + (1 - hsl[2]) * t : hsl[2] * (1 + t)
        hslToRgb(hsl[0] + skin.warmth, clamp01(hsl[1] * satFactor), clamp01(l), rgb)
        const a = sa / 255
        d[i] += (rgb[0] - d[i]) * a
        d[i + 1] += (rgb[1] - d[i + 1]) * a
        d[i + 2] += (rgb[2] - d[i + 2]) * a
      }
    }
    ctx.putImageData(imageData, 0, 0)
  }

  if (showMasks) {
    drawOverlay(ctx, w, h, masks.hair, '#ff2d55')
    drawOverlay(ctx, w, h, masks.face, '#0a84ff')
    drawOverlay(ctx, w, h, masks.body, '#30d158')
  }
}
