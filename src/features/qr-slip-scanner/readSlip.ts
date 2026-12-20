import { parseSlipQr, parseSlipText, type SlipFields } from './parseSlip'

export interface Slip extends SlipFields {
  /** Identifies the transfer, to notice a slip that was already saved. */
  ref?: string
}

const OCR_WIDTH = 1500
const MAX_SIDE = 4000
const TIMEOUT = 90_000 // the first read downloads the language data

/** Reads a slip on this device; the image is never uploaded or kept. Throws if the file is not a readable image. */
export async function readSlip(file: Blob, onProgress: (percent: number) => void): Promise<Slip> {
  const bitmap = await createImageBitmap(file)
  const ocrScale = Math.min(OCR_WIDTH / bitmap.width, MAX_SIDE / bitmap.height)
  const { canvas, ctx, image } = draw(bitmap, ocrScale)

  // Either part may fail; the user fills in whatever is missing.
  let ref: string | undefined
  try {
    const { default: jsQR } = await import('jsqr')
    const readQr = (i: ImageData) => parseSlipQr(jsQR(i.data, i.width, i.height)?.data ?? '')
    // Resizing can blur a small QR code beyond reading, so try the original size first.
    ref = readQr(draw(bitmap, Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))).image) ?? readQr(image)
  } catch (err) {
    console.error('qr failed', err)
  }
  bitmap.close()
  flattenBackground(image)
  ctx.putImageData(image, 0, 0)
  try {
    return { ref, ...parseSlipText(await readText(canvas, onProgress)) }
  } catch (err) {
    console.error('ocr failed', err)
    return { ref }
  }
}

function draw(bitmap: ImageBitmap, scale: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('no canvas')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return { canvas, ctx, image: ctx.getImageData(0, 0, canvas.width, canvas.height) }
}

/** Divides each pixel by the average around it, so text stays dark on colored and patterned slips. */
function flattenBackground({ data, width, height }: ImageData) {
  const gray = new Float32Array(width * height)
  const sums = new Float64Array((width + 1) * (height + 1)) // summed-area table
  for (let y = 0; y < height; y++) {
    let row = 0
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
      row += gray[i]
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1] + row
    }
  }
  const radius = Math.round(width / 40)
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - radius) * (width + 1)
    const bottom = Math.min(height, y + radius + 1) * (width + 1)
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - radius)
      const right = Math.min(width, x + radius + 1)
      const area = ((bottom - top) / (width + 1)) * (right - left)
      const mean = (sums[bottom + right] - sums[top + right] - sums[bottom + left] + sums[top + left]) / area
      const i = y * width + x
      const value = mean ? ((gray[i] / mean - 0.45) / 0.45) * 255 : 0
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = value // clamped to 0–255 by the array
    }
  }
}

async function readText(canvas: HTMLCanvasElement, onProgress: (percent: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  let timer: number | undefined
  let fail: (reason: unknown) => void = () => {}
  const failed = new Promise<never>((_, reject) => {
    fail = reject
    timer = window.setTimeout(() => reject(new Error('timed out')), TIMEOUT)
  })
  const starting = createWorker(['tha', 'eng'], 1, {
    logger: (m) => m.status === 'recognizing text' && onProgress(Math.round(m.progress * 100)),
    errorHandler: (err) => fail(err),
  })
  try {
    const result = starting.then((worker) => worker.recognize(canvas))
    return (await Promise.race([result, failed])).data.text
  } finally {
    window.clearTimeout(timer)
    void starting.then((worker) => worker.terminate()).catch(() => {})
  }
}
