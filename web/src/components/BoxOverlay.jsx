import React, { useEffect, useRef, useState } from 'react'

export default function BoxOverlay({ onBoxChange }) {
  const overlayRef = useRef(null)
  const [isDrawing, setIsDrawing] = useState(false)
  const [start, setStart] = useState(null)
  const [rect, setRect] = useState(null)

  useEffect(() => {
    const overlay = overlayRef.current
    if (!overlay) return

    const onMouseDown = (e) => {
      setIsDrawing(true)
      const { left, top } = overlay.getBoundingClientRect()
      setStart({ x: e.clientX - left, y: e.clientY - top })
      setRect(null)
    }
    const onMouseMove = (e) => {
      if (!isDrawing || !start) return
      const { left, top } = overlay.getBoundingClientRect()
      const x = e.clientX - left
      const y = e.clientY - top
      const w = Math.max(1, x - start.x)
      const h = Math.max(1, y - start.y)
      setRect({ x: start.x, y: start.y, w, h })
    }
    const onMouseUp = () => {
      setIsDrawing(false)
      if (rect) {
        const { width: W, height: H } = overlay.getBoundingClientRect()
        // Normalized [x/W, y/H, w/W, h/H]
        const norm = [rect.x / W, rect.y / H, rect.w / W, rect.h / H]
        onBoxChange?.(norm)
      }
    }

    overlay.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)

    return () => {
      overlay.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [isDrawing, start, rect, onBoxChange])

  return (
    <div className="relative">
      <div ref={overlayRef} className="absolute inset-0 cursor-crosshair"></div>
      {rect && (
        <div
          className="absolute border-2 border-blue-400 bg-blue-200/20"
          style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
        />
      )}
    </div>
  )
}

