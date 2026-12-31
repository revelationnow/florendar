import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Flower } from '../art/Flower'
import { VisionArt } from '../art/VisionArt'
import { COLORS } from '../data/areas'
import type { ColorId, FlowerKind } from '../data/types'

/** Draws one of the app's own drawings into an image file, as base64. */
async function draw(node: React.ReactNode, w: number, h: number, type: string): Promise<string> {
  const box = document.createElement('div')
  const root = createRoot(box)
  flushSync(() => root.render(node))
  const svg = box.querySelector('svg')!
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  svg.setAttribute('width', String(w))
  svg.setAttribute('height', String(h))
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.outerHTML)}`
  root.unmount()
  return paint(src, w, h, type)
}

/** Fills w by h with the image, cutting off what doesn't fit, or shrinks it to fit within when `whole`. */
async function paint(src: string, w: number, h: number, type: string, whole = false): Promise<string> {
  const img = new Image()
  img.src = src
  await img.decode()
  const by = whole ? Math.min(1, w / img.naturalWidth, h / img.naturalHeight) : 1
  const c = document.createElement('canvas')
  c.width = whole ? Math.round(img.naturalWidth * by) : w
  c.height = whole ? Math.round(img.naturalHeight * by) : h
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL(type, 0.8).split(',')[1]
}

/** `daisy-blue` closed, or `daisy-blue-open` in bloom. */
export function flowerPicture(key: string) {
  const [kind, color, open] = key.split('-') as [FlowerKind, ColorId, string?]
  return draw(<Flower kind={kind} color={COLORS[color].petal} progress={open ? 1 : 0.4} />, 132, 276, 'image/png')
}
export const visionPicture = (v: { image: string | null; art: string | null }) =>
  v.image ? paint(v.image, 720, 720, 'image/jpeg', true) : draw(<VisionArt art={v.art ?? 'sunset'} />, 600, 500, 'image/jpeg')
