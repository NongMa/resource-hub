'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

const VIEWPORT = 300
const OUTPUT = 256

type Point = { x: number; y: number }

type Props = {
  file: File
  open: boolean
  onClose: () => void
  onCropped: (blob: Blob, ext: string) => void
}

/**
 * Circular avatar cropper. The user can drag the image and zoom it; the crop
 * always stays centered and the exported square is drawn from the original
 * pixels (not from a downscaled preview).
 */
export function AvatarCropper({ file, open, onClose, onCropped }: Props) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 })
  const dragRef = useRef<{ startX: number; startY: number; origin: Point } | null>(null)
  const objectUrl = useRef('')

  useEffect(() => {
    if (!open) return
    const url = URL.createObjectURL(file)
    objectUrl.current = url
    const image = new window.Image()
    image.onload = () => {
      setImg(image)
      setZoom(1)
      setOffset({ x: 0, y: 0 })
    }
    image.src = url
    return () => {
      URL.revokeObjectURL(url)
      setImg(null)
    }
  }, [file, open])

  const baseScale = img ? Math.max(VIEWPORT / img.naturalWidth, VIEWPORT / img.naturalHeight) : 1
  const dispW = img ? img.naturalWidth * baseScale * zoom : 0
  const dispH = img ? img.naturalHeight * baseScale * zoom : 0
  const maxX = Math.max(0, (dispW - VIEWPORT) / 2)
  const maxY = Math.max(0, (dispH - VIEWPORT) / 2)

  const clamp = useCallback((p: Point): Point => ({
    x: Math.min(maxX, Math.max(-maxX, p.x)),
    y: Math.min(maxY, Math.max(-maxY, p.y)),
  }), [maxX, maxY])

  function onPointerDown(e: React.PointerEvent) {
    dragRef.current = { startX: e.clientX, startY: e.clientY, origin: offset }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: React.PointerEvent) {
    const drag = dragRef.current
    if (!drag) return
    setOffset(clamp({
      x: drag.origin.x + (e.clientX - drag.startX),
      y: drag.origin.y + (e.clientY - drag.startY),
    }))
  }

  function onPointerUp() {
    dragRef.current = null
  }

  function changeZoom(next: number) {
    const value = Math.min(3, Math.max(1, next))
    setZoom(value)
    setOffset((current) => {
      const dm = Math.max(VIEWPORT / (img?.naturalWidth || 1), VIEWPORT / (img?.naturalHeight || 1))
      const w = (img?.naturalWidth || 1) * dm * value
      const h = (img?.naturalHeight || 1) * dm * value
      return clamp({
        x: current.x * (w / ((img?.naturalWidth || 1) * dm * zoom)),
        y: current.y * (h / ((img?.naturalHeight || 1) * dm * zoom)),
      })
    })
  }

  async function confirm() {
    if (!img) return
    const scale = baseScale * zoom
    const sw = Math.min(img.naturalWidth, VIEWPORT / scale)
    const sh = Math.min(img.naturalHeight, VIEWPORT / scale)
    const sx = Math.min(img.naturalWidth - sw, Math.max(0, (dispW / 2 - VIEWPORT / 2 - offset.x) / scale))
    const sy = Math.min(img.naturalHeight - sh, Math.max(0, (dispH / 2 - VIEWPORT / 2 - offset.y) / scale))

    const canvas = document.createElement('canvas')
    canvas.width = OUTPUT
    canvas.height = OUTPUT
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, OUTPUT, OUTPUT)
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, OUTPUT, OUTPUT)
    canvas.toBlob((blob) => {
      if (blob) onCropped(blob, 'jpg')
    }, 'image/jpeg', 0.9)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>裁剪头像</DialogTitle>
        </DialogHeader>
        <div className="flex justify-center">
          <div
            className="relative touch-none cursor-grab overflow-hidden rounded-full border border-border bg-muted"
            style={{ width: VIEWPORT, height: VIEWPORT, maxWidth: '100%' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {img && (
              <div
                className="absolute left-1/2 top-1/2 select-none"
                style={{
                  width: dispW,
                  height: dispH,
                  transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)`,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.src} alt="待裁剪图片" draggable={false} className="h-full w-full object-fill" />
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 rounded-full border border-white/40" />
          </div>
        </div>
        <div className="flex items-center gap-3 px-2">
          <span className="shrink-0 text-sm text-muted-foreground">缩放</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(e) => changeZoom(Number(e.target.value))}
            className="h-2 flex-1 cursor-pointer"
            aria-label="头像缩放"
          />
          <span className="w-10 shrink-0 text-right text-sm tabular-nums text-muted-foreground">{zoom.toFixed(1)}x</span>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>取消</Button>
          <Button onClick={() => void confirm()} disabled={!img}>使用图片</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
