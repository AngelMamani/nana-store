import { deflate } from "pako"
import { code128Modules } from "./code128.ts"

const SERVICE = "0000ff00-0000-1000-8000-00805f9b34fb"
const WRITE = "0000ff02-0000-1000-8000-00805f9b34fb"
const FLOW = "0000ff03-0000-1000-8000-00805f9b34fb"
const WIDTH = 384
const HEIGHT = 240
const CHUNK = 90

export type LabelCopy = { code: string; caption: string; price: string }

type P50Characteristic = {
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>
  writeValue: (value: BufferSource) => Promise<void>
  startNotifications: () => Promise<P50Characteristic>
  addEventListener: (type: "characteristicvaluechanged", listener: (event: Event) => void) => void
}

type PrinterDevice = {
  gatt?: {
    connected: boolean
    connect: () => Promise<{ getPrimaryService: (uuid: string) => Promise<{ getCharacteristic: (uuid: string) => Promise<P50Characteristic> }> }>
  }
  addEventListener?: (type: "gattserverdisconnected", listener: () => void) => void
}

type BluetoothApi = {
  requestDevice: (options: { filters: Array<{ namePrefix: string }>; optionalServices: string[] }) => Promise<PrinterDevice>
}

let remembered: PrinterDevice | null = null
let session: { write: P50Characteristic; credits: ReturnType<typeof listenCredits> } | null = null

function zlibCompress(raw: Uint8Array) {
  // La P50S descarta el dibujo si la ventana zlib no es de 1 KB (CMF 0x28).
  return deflate(raw, { level: 6, windowBits: 10 })
}

function renderLabel(label: LabelCopy) {
  const canvas = document.createElement("canvas")
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext("2d")
  if (!context) throw new Error("No se pudo dibujar la etiqueta.")
  context.fillStyle = "#ffffff"
  context.fillRect(0, 0, WIDTH, HEIGHT)
  context.fillStyle = "#000000"
  const edge = 16
  const modules = code128Modules(label.code)
  const moduleWidth = Math.max(1, Math.floor((WIDTH - edge * 2) / modules.length))
  const barcodeWidth = moduleWidth * modules.length
  const barcodeX = Math.max(0, Math.floor((WIDTH - barcodeWidth) / 2))
  const center = WIDTH / 2
  context.textAlign = "center"
  const textWidth = WIDTH - edge * 2
  let codeSize = 18
  context.font = `bold ${codeSize}px sans-serif`
  while (codeSize > 12 && context.measureText(label.code).width > textWidth) {
    codeSize -= 1
    context.font = `bold ${codeSize}px sans-serif`
  }
  let captionSize = 15
  context.font = `${captionSize}px sans-serif`
  while (captionSize > 12 && context.measureText(label.caption).width > textWidth) {
    captionSize -= 1
    context.font = `${captionSize}px sans-serif`
  }
  const barcodeHeight = 78
  const priceSize = 20
  const block = barcodeHeight + 14 + codeSize + 8 + captionSize + 12 + priceSize
  const origin = Math.min(HEIGHT - block - 8, Math.max(72, Math.round((HEIGHT - block) / 2) + 28))
  let x = barcodeX
  for (const bit of modules) {
    if (bit) context.fillRect(x, origin, moduleWidth, barcodeHeight)
    x += moduleWidth
  }
  const codeY = origin + barcodeHeight + 10 + codeSize
  context.font = `bold ${codeSize}px sans-serif`
  context.fillText(label.code, center, codeY)
  const captionY = codeY + 6 + captionSize
  context.font = `${captionSize}px sans-serif`
  context.fillText(label.caption, center, captionY)
  context.font = `bold ${priceSize}px sans-serif`
  context.fillText(label.price, center, captionY + 10 + priceSize)
  const pixels = context.getImageData(0, 0, WIDTH, HEIGHT).data
  const bytesPerRow = WIDTH / 8
  const raster = new Uint8Array(bytesPerRow * HEIGHT)
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let px = 0; px < WIDTH; px += 1) {
      const offset = (y * WIDTH + px) * 4
      const luma = pixels[offset] * 0.3 + pixels[offset + 1] * 0.59 + pixels[offset + 2] * 0.11
      if (luma < 160) raster[y * bytesPerRow + (px >> 3)] |= 0x80 >> (px & 7)
    }
  }
  return raster
}

function bitmapCommand(compressed: Uint8Array) {
  const bytesPerRow = WIDTH / 8
  const header = new Uint8Array(10 + compressed.length)
  header[0] = 0x1f
  header[1] = 0x10
  header[2] = (bytesPerRow >> 8) & 0xff
  header[3] = bytesPerRow & 0xff
  header[4] = (HEIGHT >> 8) & 0xff
  header[5] = HEIGHT & 0xff
  new DataView(header.buffer).setUint32(6, compressed.length)
  header.set(compressed, 10)
  return header
}

function concat(parts: Uint8Array[]) {
  const size = parts.reduce((sum, part) => sum + part.length, 0)
  const job = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    job.set(part, offset)
    offset += part.length
  }
  return job
}

function labelJob(bitmap: Uint8Array) {
  return concat([
    new Uint8Array([0x1f, 0xb2, 0x00]),
    new Uint8Array([0x1f, 0x80, 0x01, 0x20]),
    new Uint8Array([0x1f, 0x70, 0x01, 0x08]),
    new Uint8Array([0x1f, 0xc0, 0x01, 0x00]),
    new Uint8Array([0x1f, 0x11, 0x51]),
    bitmap,
    new Uint8Array([0x1f, 0xc0, 0x01, 0x01]),
    new Uint8Array([0x1f, 0x11, 0x50]),
  ])
}

async function connectPrinter() {
  const bluetooth = (navigator as Navigator & { bluetooth?: BluetoothApi }).bluetooth
  if (!bluetooth) throw new Error("Este navegador no puede hablar con la P50S. Ábrelo en Chrome del celular.")
  let device = remembered
  if (!device?.gatt?.connected) {
    device = await bluetooth.requestDevice({
      filters: [{ namePrefix: "P50" }],
      optionalServices: [SERVICE],
    })
    remembered = device
  }
  const server = await device.gatt?.connect()
  if (!server) throw new Error("No se pudo conectar con la P50S.")
  const service = await server.getPrimaryService(SERVICE)
  const write = await service.getCharacteristic(WRITE)
  const flow = await service.getCharacteristic(FLOW)
  return { device, write, flow }
}

async function printerSession() {
  if (session && remembered?.gatt?.connected) return session
  const { device, write, flow } = await connectPrinter()
  const credits = listenCredits(flow)
  await flow.startNotifications().catch(() => undefined)
  session = { write, credits }
  device.addEventListener?.("gattserverdisconnected", () => {
    session = null
  })
  return session
}

function listenCredits(flow: P50Characteristic) {
  let credits = 0
  let heard = false
  const waiters: Array<() => void> = []
  const onValue = (event: Event) => {
    const value = (event.target as { value?: DataView } | null)?.value
    if (!value || value.byteLength < 2 || value.getUint8(0) !== 0x01) return
    const next = value.getUint8(1)
    credits = next === 0x04 ? 4 : credits + next
    heard = true
    waiters.splice(0).forEach((wake) => wake())
  }
  flow.addEventListener("characteristicvaluechanged", onValue)
  const wait = (ms: number) =>
    new Promise<void>((resolve) => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        resolve()
      }
      const timer = window.setTimeout(finish, ms)
      waiters.push(() => {
        window.clearTimeout(timer)
        finish()
      })
    })
  return {
    async start() {
      await flow.startNotifications()
    },
    async take() {
      const started = Date.now()
      while (credits <= 0 && Date.now() - started < (heard ? 3000 : 500)) await wait(60)
      if (credits > 0) credits -= 1
    },
    async idle() {
      const started = Date.now()
      while (credits < 4 && Date.now() - started < 2500) await wait(80)
    },
  }
}

async function writeJob(write: P50Characteristic, credits: ReturnType<typeof listenCredits>, job: Uint8Array) {
  const send = write.writeValueWithoutResponse?.bind(write) ?? write.writeValue.bind(write)
  for (let offset = 0; offset < job.length; offset += CHUNK) {
    await credits.take()
    await send(job.slice(offset, offset + CHUNK))
    await new Promise((resolve) => window.setTimeout(resolve, 30))
  }
}

export async function printP50Labels(labels: LabelCopy[], onStep?: (index: number) => void) {
  if (!labels.length) throw new Error("No hay etiquetas para imprimir.")
  for (let index = 0; index < labels.length; index += 1) {
    onStep?.(index)
    const { write, credits } = await printerSession()
    const raster = renderLabel(labels[index])
    const compressed = zlibCompress(raster)
    await writeJob(write, credits, labelJob(bitmapCommand(compressed)))
    await credits.idle()
    if (index < labels.length - 1) await new Promise((resolve) => window.setTimeout(resolve, 3000))
  }
}
