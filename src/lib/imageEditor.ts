import { applyRetouch } from './retouch'
import type { Retouch } from './retouch'
import type { Masks } from './segmentation'

export type Adjustments = {
  brightness: number // 100 = giữ nguyên
  contrast: number // 100 = giữ nguyên
  saturation: number // 100 = giữ nguyên
  rotation: number // 0, 90, 180, 270
  flipX: boolean
  flipY: boolean
}

export type ExportFormat = 'image/png' | 'image/jpeg' | 'image/webp'

export const defaultAdjustments: Adjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  rotation: 0,
  flipX: false,
  flipY: false,
}

type RenderOptions = {
  maxSide?: number // thu nhỏ để xem trước cho nhẹ
  background?: string // nền (cần cho JPEG vì không có độ trong suốt)
  masks?: Masks // mặt nạ tóc/da (nếu đã nhận diện xong)
  retouch?: Retouch // thông số đổi màu tóc/da
  showMasks?: boolean // hiện vùng nhận diện (chỉ dùng khi xem trước)
}

// Luôn vẽ từ ảnh gốc theo bộ thông số hiện tại, ảnh gốc không bị thay đổi.
export function render(
  img: HTMLImageElement,
  adj: Adjustments,
  canvas: HTMLCanvasElement,
  options: RenderOptions = {},
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const srcW = img.naturalWidth
  const srcH = img.naturalHeight
  const scale = options.maxSide
    ? Math.min(1, options.maxSide / Math.max(srcW, srcH))
    : 1

  // Bước 1: vẽ ảnh gốc (đã thu nhỏ nếu cần) lên canvas nền, rồi đổi màu tóc/da
  const baseW = Math.max(1, Math.round(srcW * scale))
  const baseH = Math.max(1, Math.round(srcH * scale))
  const base = document.createElement('canvas')
  base.width = baseW
  base.height = baseH
  const bctx = base.getContext('2d', { willReadFrequently: true })
  if (!bctx) return
  bctx.imageSmoothingQuality = 'high'
  bctx.drawImage(img, 0, 0, baseW, baseH)
  if (options.masks && options.retouch) {
    applyRetouch(bctx, baseW, baseH, options.masks, options.retouch, options.showMasks ?? false)
  }

  // Bước 2: xoay, lật và chỉnh màu chung
  const swap = adj.rotation % 180 !== 0
  // Đổi kích thước canvas sẽ tự reset mọi trạng thái vẽ
  canvas.width = swap ? baseH : baseW
  canvas.height = swap ? baseW : baseH

  if (options.background) {
    ctx.fillStyle = options.background
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }

  ctx.filter = `brightness(${adj.brightness}%) contrast(${adj.contrast}%) saturate(${adj.saturation}%)`
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.scale(adj.flipX ? -1 : 1, adj.flipY ? -1 : 1)
  ctx.rotate((adj.rotation * Math.PI) / 180)
  ctx.drawImage(base, -baseW / 2, -baseH / 2)
}

// Xuất ảnh ở độ phân giải gốc (không thu nhỏ, không hiện lớp vùng nhận diện)
export function exportImage(
  img: HTMLImageElement,
  adj: Adjustments,
  format: ExportFormat,
  quality: number, // 0 đến 1, chỉ có tác dụng với JPEG và WebP
  extras: { masks?: Masks; retouch?: Retouch } = {},
): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  render(img, adj, canvas, {
    background: format === 'image/jpeg' ? '#ffffff' : undefined,
    masks: extras.masks,
    retouch: extras.retouch,
  })
  return new Promise((resolve) => canvas.toBlob(resolve, format, quality))
}
