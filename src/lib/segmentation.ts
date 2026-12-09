import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision'

export type Masks = {
  hair: HTMLCanvasElement
  face: HTMLCanvasElement
  body: HTMLCanvasElement
  // Tỉ lệ diện tích ảnh mà mỗi vùng chiếm (0 đến 1)
  coverage: { hair: number; skin: number }
}

const BASE = import.meta.env.BASE_URL
const MODEL_URL = `${BASE}models/selfie_multiclass_256x256.tflite`
const WASM_URL = `${BASE}mediapipe/wasm`
const SEGMENT_MAX_SIDE = 1024

// Nhãn của mô hình selfie_multiclass: 0 nền, 1 tóc, 2 da cơ thể, 3 da mặt, 4 quần áo, 5 khác
const CLASS_HAIR = 1
const CLASS_BODY = 2
const CLASS_FACE = 3

let segmenterPromise: Promise<ImageSegmenter> | null = null

function getSegmenter(): Promise<ImageSegmenter> {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const fileset = await FilesetResolver.forVisionTasks(WASM_URL)
      return ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL },
        runningMode: 'IMAGE',
        outputCategoryMask: true,
        outputConfidenceMasks: false,
      })
    })()
    // Nếu khởi tạo lỗi thì cho phép thử lại lần sau
    segmenterPromise.catch(() => {
      segmenterPromise = null
    })
  }
  return segmenterPromise
}

// Tạo canvas chỉ có kênh alpha: 255 nơi thuộc vùng cần lấy, 0 nơi khác
function makeMaskCanvas(
  categories: Uint8Array,
  w: number,
  h: number,
  cls: number,
): { canvas: HTMLCanvasElement; count: number } {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const imageData = ctx.createImageData(w, h)
  let count = 0
  for (let i = 0; i < w * h; i++) {
    if (categories[i] === cls) {
      imageData.data[i * 4 + 3] = 255
      count++
    }
  }
  ctx.putImageData(imageData, 0, 0)
  return { canvas, count }
}

export async function segmentPerson(img: HTMLImageElement): Promise<Masks> {
  const segmenter = await getSegmenter()

  // Thu nhỏ ảnh trước khi nhận diện cho nhanh và nhẹ bộ nhớ
  const scale = Math.min(1, SEGMENT_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
  const input = document.createElement('canvas')
  input.width = Math.max(1, Math.round(img.naturalWidth * scale))
  input.height = Math.max(1, Math.round(img.naturalHeight * scale))
  input.getContext('2d')!.drawImage(img, 0, 0, input.width, input.height)

  const result = segmenter.segment(input)
  try {
    const mask = result.categoryMask
    if (!mask) throw new Error('Mô hình không trả về mặt nạ')
    const categories = mask.getAsUint8Array()
    const w = mask.width
    const h = mask.height

    const hair = makeMaskCanvas(categories, w, h, CLASS_HAIR)
    const face = makeMaskCanvas(categories, w, h, CLASS_FACE)
    const body = makeMaskCanvas(categories, w, h, CLASS_BODY)
    const total = w * h

    return {
      hair: hair.canvas,
      face: face.canvas,
      body: body.canvas,
      coverage: {
        hair: hair.count / total,
        skin: (face.count + body.count) / total,
      },
    }
  } finally {
    result.close()
  }
}
