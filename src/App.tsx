import { useEffect, useRef, useState } from 'react'
import { defaultAdjustments, exportImage, render } from './lib/imageEditor'
import type { Adjustments, ExportFormat } from './lib/imageEditor'

const PREVIEW_MAX_SIDE = 1200

const EXTENSIONS: Record<ExportFormat, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

type SliderProps = {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}

function Slider({ label, value, min, max, onChange }: SliderProps) {
  return (
    <label className="slider">
      <span>
        {label}: {value}%
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  )
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [fileName, setFileName] = useState('quantium')
  const [adj, setAdj] = useState<Adjustments>(defaultAdjustments)
  const [format, setFormat] = useState<ExportFormat>('image/png')
  const [quality, setQuality] = useState(90)

  function set<K extends keyof Adjustments>(key: K, value: Adjustments[K]) {
    setAdj((a) => ({ ...a, [key]: value }))
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      setImg(image)
      setFileName(file.name.replace(/\.[^.]+$/, ''))
      setAdj(defaultAdjustments)
      URL.revokeObjectURL(url)
    }
    image.onerror = () => {
      alert('Không đọc được tệp ảnh này.')
      URL.revokeObjectURL(url)
    }
    image.src = url
  }

  // Xem trước: vẽ lại bản thu nhỏ mỗi khi thông số thay đổi
  useEffect(() => {
    if (img && canvasRef.current) {
      render(img, adj, canvasRef.current, { maxSide: PREVIEW_MAX_SIDE })
    }
  }, [img, adj])

  async function download() {
    if (!img) return
    const blob = await exportImage(img, adj, format, quality / 100)
    if (!blob) {
      alert('Không xuất được ảnh.')
      return
    }
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${fileName}-edited.${EXTENSIONS[format]}`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="app">
      <h1>Quantium</h1>
      <input type="file" accept="image/*" onChange={handleFile} />

      {!img && <p className="hint">Chọn một ảnh để bắt đầu chỉnh sửa.</p>}

      {img && (
        <div className="layout">
          <div className="preview">
            <canvas ref={canvasRef} />
          </div>

          <div className="panel">
            <h2>Màu sắc</h2>
            <Slider label="Độ sáng" value={adj.brightness} min={0} max={200} onChange={(v) => set('brightness', v)} />
            <Slider label="Tương phản" value={adj.contrast} min={0} max={200} onChange={(v) => set('contrast', v)} />
            <Slider label="Bão hòa" value={adj.saturation} min={0} max={200} onChange={(v) => set('saturation', v)} />

            <h2>Biến đổi</h2>
            <div className="row">
              <button onClick={() => set('rotation', (adj.rotation + 270) % 360)}>⟲ Xoay trái</button>
              <button onClick={() => set('rotation', (adj.rotation + 90) % 360)}>⟳ Xoay phải</button>
            </div>
            <div className="row">
              <button onClick={() => set('flipX', !adj.flipX)}>⇆ Lật ngang</button>
              <button onClick={() => set('flipY', !adj.flipY)}>⇅ Lật dọc</button>
            </div>
            <button onClick={() => setAdj(defaultAdjustments)}>Đặt lại tất cả</button>

            <h2>Xuất ảnh</h2>
            <label className="field">
              Định dạng
              <select value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)}>
                <option value="image/png">PNG (không mất chất lượng)</option>
                <option value="image/jpeg">JPEG (nhẹ)</option>
                <option value="image/webp">WebP (nhẹ, hiện đại)</option>
              </select>
            </label>
            {format !== 'image/png' && (
              <Slider label="Chất lượng" value={quality} min={10} max={100} onChange={setQuality} />
            )}
            <button className="primary" onClick={download}>Tải ảnh về</button>
          </div>
        </div>
      )}
    </div>
  )
}
