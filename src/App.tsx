import { useEffect, useRef, useState } from 'react'

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [rotation, setRotation] = useState(0)
  const [brightness, setBrightness] = useState(100)

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      setImg(image)
      setRotation(0)
      setBrightness(100)
      URL.revokeObjectURL(url)
    }
    image.src = url
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !img) return
    const ctx = canvas.getContext('2d')!
    const swap = rotation % 180 !== 0
    canvas.width = swap ? img.height : img.width
    canvas.height = swap ? img.width : img.height
    ctx.filter = `brightness(${brightness}%)`
    ctx.translate(canvas.width / 2, canvas.height / 2)
    ctx.rotate((rotation * Math.PI) / 180)
    ctx.drawImage(img, -img.width / 2, -img.height / 2)
  }, [img, rotation, brightness])

  function download() {
    canvasRef.current?.toBlob((blob) => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = 'quantium.png'
      a.click()
      URL.revokeObjectURL(a.href)
    })
  }

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: 24 }}>
      <h1>Quantium</h1>
      <input type="file" accept="image/*" onChange={handleFile} />

      {img && (
        <>
          <div style={{ margin: '16px 0', display: 'flex', gap: 16, alignItems: 'center' }}>
            <button onClick={() => setRotation((r) => (r + 90) % 360)}>Xoay 90°</button>
            <label>
              Độ sáng: {brightness}%{' '}
              <input
                type="range"
                min={0}
                max={200}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
              />
            </label>
            <button onClick={download}>Tải ảnh về</button>
          </div>
          <canvas ref={canvasRef} style={{ maxWidth: '100%', border: '1px solid #ccc' }} />
        </>
      )}
    </div>
  )
}
