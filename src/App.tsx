import { useEffect, useRef, useState } from 'react'
import { defaultAdjustments, exportImage, render } from './lib/imageEditor'
import type { Adjustments, ExportFormat } from './lib/imageEditor'
import { defaultRetouch, HAIR_PRESETS, SKIN_PRESETS } from './lib/retouch'
import type { Retouch } from './lib/retouch'
import { segmentPerson } from './lib/segmentation'
import type { Masks } from './lib/segmentation'

const PREVIEW_MAX_SIDE = 1200

const EXTENSIONS: Record<ExportFormat, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

type SegStatus = 'idle' | 'loading' | 'ready' | 'error'

type SliderProps = {
  label: string
  value: number
  min: number
  max: number
  unit?: string
  onChange: (value: number) => void
}

function Slider({ label, value, min, max, unit = '%', onChange }: SliderProps) {
  return (
    <label className="slider">
      <span>
        {label}: {value}
        {unit}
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
  const segToken = useRef(0)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [fileName, setFileName] = useState('quantium')
  const [adj, setAdj] = useState<Adjustments>(defaultAdjustments)
  const [retouch, setRetouch] = useState<Retouch>(defaultRetouch)
  const [masks, setMasks] = useState<Masks | null>(null)
  const [segStatus, setSegStatus] = useState<SegStatus>('idle')
  const [showMasks, setShowMasks] = useState(false)
  const [format, setFormat] = useState<ExportFormat>('image/png')
  const [quality, setQuality] = useState(90)
  const [exporting, setExporting] = useState(false)

  function set<K extends keyof Adjustments>(key: K, value: Adjustments[K]) {
    setAdj((a) => ({ ...a, [key]: value }))
  }

  function setHair<K extends keyof Retouch['hair']>(key: K, value: Retouch['hair'][K]) {
    setRetouch((r) => ({ ...r, hair: { ...r.hair, [key]: value } }))
  }

  function setSkin<K extends keyof Retouch['skin']>(key: K, value: Retouch['skin'][K]) {
    setRetouch((r) => ({ ...r, skin: { ...r.skin, [key]: value } }))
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
      setRetouch(defaultRetouch)
      setMasks(null)
      URL.revokeObjectURL(url)

      // Nhận diện tóc và da (chạy ngầm, bỏ qua kết quả cũ nếu người dùng đã chọn ảnh khác)
      const token = ++segToken.current
      setSegStatus('loading')
      segmentPerson(image)
        .then((m) => {
          if (token !== segToken.current) return
          setMasks(m)
          setSegStatus('ready')
        })
        .catch((err) => {
          console.error('Lỗi nhận diện:', err)
          if (token !== segToken.current) return
          setSegStatus('error')
        })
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
      render(img, adj, canvasRef.current, {
        maxSide: PREVIEW_MAX_SIDE,
        masks: masks ?? undefined,
        retouch,
        showMasks,
      })
    }
  }, [img, adj, masks, retouch, showMasks])

  async function download() {
    if (!img) return
    setExporting(true)
    try {
      // Nhường một nhịp để nút kịp hiện trạng thái "Đang xử lý"
      await new Promise((r) => setTimeout(r, 30))
      const blob = await exportImage(img, adj, format, quality / 100, {
        masks: masks ?? undefined,
        retouch,
      })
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
    } finally {
      setExporting(false)
    }
  }

  function resetAll() {
    setAdj(defaultAdjustments)
    setRetouch(defaultRetouch)
  }

  const noPerson =
    segStatus === 'ready' &&
    masks !== null &&
    masks.coverage.hair < 0.001 &&
    masks.coverage.skin < 0.001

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
            <div className={`status ${segStatus}`}>
              {segStatus === 'loading' && 'Đang nhận diện tóc và da…'}
              {segStatus === 'error' &&
                'Không chạy được mô hình nhận diện. Hãy kiểm tra đã chạy scripts/setup-ai.sh chưa (xem Console của trình duyệt để biết lỗi).'}
              {segStatus === 'ready' && !noPerson && 'Đã nhận diện xong.'}
              {noPerson && 'Không tìm thấy người trong ảnh, thử ảnh chân dung rõ mặt hơn.'}
            </div>

            <h2>Tóc</h2>
            <fieldset disabled={!masks}>
              <div className="swatches">
                <button
                  className="swatch none"
                  title="Giữ màu gốc"
                  onClick={() => setHair('amount', 0)}
                >
                  ✕
                </button>
                {HAIR_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    className="swatch"
                    title={p.name}
                    style={{ background: p.swatch }}
                    onClick={() =>
                      setRetouch((r) => ({
                        ...r,
                        hair: {
                          hue: p.hue,
                          saturation: p.saturation,
                          lightness: p.lightness,
                          amount: r.hair.amount > 0 ? r.hair.amount : 100,
                        },
                      }))
                    }
                  />
                ))}
              </div>
              <Slider label="Mức áp dụng" value={retouch.hair.amount} min={0} max={100} onChange={(v) => setHair('amount', v)} />
              <Slider label="Sắc độ (hue)" value={retouch.hair.hue} min={0} max={360} unit="°" onChange={(v) => setHair('hue', v)} />
              <Slider label="Độ rực" value={retouch.hair.saturation} min={0} max={100} onChange={(v) => setHair('saturation', v)} />
              <Slider label="Độ sáng" value={retouch.hair.lightness} min={-50} max={50} onChange={(v) => setHair('lightness', v)} />
            </fieldset>

            <h2>Da</h2>
            <fieldset disabled={!masks}>
              <div className="row wrap">
                {SKIN_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    onClick={() =>
                      setRetouch((r) => ({
                        ...r,
                        skin: { ...r.skin, tone: p.tone, warmth: p.warmth, saturation: p.saturation },
                      }))
                    }
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <Slider label="Tông da (tối ↔ sáng)" value={retouch.skin.tone} min={-60} max={60} unit="" onChange={(v) => setSkin('tone', v)} />
              <Slider label="Sắc da (đỏ ↔ vàng)" value={retouch.skin.warmth} min={-20} max={20} unit="" onChange={(v) => setSkin('warmth', v)} />
              <Slider label="Độ rực" value={retouch.skin.saturation} min={-50} max={50} unit="" onChange={(v) => setSkin('saturation', v)} />
              <label className="check">
                <input
                  type="checkbox"
                  checked={retouch.skin.faceOnly}
                  onChange={(e) => setSkin('faceOnly', e.target.checked)}
                />
                Chỉ da mặt
              </label>
            </fieldset>

            <h2>Vùng chỉnh sửa</h2>
            <fieldset disabled={!masks}>
              <Slider label="Làm mềm viền" value={retouch.feather} min={0} max={10} unit="" onChange={(v) => setRetouch((r) => ({ ...r, feather: v }))} />
              <label className="check">
                <input type="checkbox" checked={showMasks} onChange={(e) => setShowMasks(e.target.checked)} />
                Hiện vùng nhận diện (đỏ: tóc, xanh dương: mặt, xanh lá: da cơ thể)
              </label>
            </fieldset>

            <h2>Màu sắc chung</h2>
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
            <button onClick={resetAll}>Đặt lại tất cả</button>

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
            <button className="primary" onClick={download} disabled={exporting}>
              {exporting ? 'Đang xử lý…' : 'Tải ảnh về'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
