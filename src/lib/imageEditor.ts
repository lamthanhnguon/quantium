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
  const swap = adj.rotation % 180 !== 0
  const fullW = swap ? srcH : srcW
  const fullH = swap ? srcW : srcH
  const scale = options.maxSide
    ? Math.min(1, options.maxSide / Math.max(fullW, fullH))
    : 1

  // Đổi kích thước canvas sẽ tự reset mọi trạng thái vẽ
  canvas.width = Math.max(1, Math.round(fullW * scale))
  canvas.height = Math.max(1, Math.round(fullH * scale))

  if (options.background) {
    ctx.fillStyle = options.background
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }

  ctx.filter = `brightness(${adj.brightness}%) contrast(${adj.contrast}%) saturate(${adj.saturation}%)`
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.scale(adj.flipX ? -1 : 1, adj.flipY ? -1 : 1)
  ctx.rotate((adj.rotation * Math.PI) / 180)
  ctx.drawImage(
    img,
    (-srcW * scale) / 2,
    (-srcH * scale) / 2,
    srcW * scale,
    srcH * scale,
  )
}

// Xuất ảnh ở độ phân giải gốc (không thu nhỏ)
export function exportImage(
  img: HTMLImageElement,
  adj: Adjustments,
  format: ExportFormat,
  quality: number, // 0 đến 1, chỉ có tác dụng với JPEG và WebP
): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  render(img, adj, canvas, {
    background: format === 'image/jpeg' ? '#ffffff' : undefined,
  })
  return new Promise((resolve) => canvas.toBlob(resolve, format, quality))
}
