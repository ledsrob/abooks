import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import './BottomSheet.css'

/**
 * Нижній аркуш (bottom sheet) як в iOS: виїжджає знизу з пружною анімацією,
 * закривається тапом по фону або потягом за ручку вниз.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
}) {
  // mounted — аркуш у DOM; shown — у відкритому положенні (для анімації появи/зникнення)
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)
  const sheetRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; dy: number; t: number } | null>(null)

  useEffect(() => {
    if (open) {
      setMounted(true)
      // два кадри: спершу малюємо в закритому положенні, потім запускаємо перехід
      requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
    } else {
      setShown(false)
      const t = window.setTimeout(() => setMounted(false), 380)
      return () => window.clearTimeout(t)
    }
  }, [open])

  if (!mounted) return null

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { y: e.clientY, dy: 0, t: performance.now() }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    sheetRef.current?.classList.add('is-dragging')
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current || !sheetRef.current) return
    const dy = e.clientY - drag.current.y
    drag.current.dy = dy
    // вгору тягнеться «туго» (як гума), вниз — за пальцем
    const offset = dy > 0 ? dy : dy / 4
    sheetRef.current.style.transform = `translateY(${offset}px)`
  }
  const onPointerUp = () => {
    const d = drag.current
    drag.current = null
    const el = sheetRef.current
    if (!d || !el) return
    el.classList.remove('is-dragging')
    el.style.transform = ''
    const velocity = d.dy / Math.max(performance.now() - d.t, 1) // px/мс
    if (d.dy > el.offsetHeight * 0.3 || velocity > 0.6) onClose()
  }

  return createPortal(
    <div className={'sheet-root' + (shown ? ' is-open' : '')}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet__grip" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <div className="sheet__handle" />
          {title && <div className="sheet__title">{title}</div>}
        </div>
        <div className="sheet__body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
