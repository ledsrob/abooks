import { useEffect, useRef, useState } from 'react'

/** Тимчасова адреса (blob:…) для Blob — щоб показати картинку з IndexedDB. */
export function useObjectUrl(blob: Blob | undefined | null): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) {
      setUrl(undefined)
      return
    }
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

/**
 * Довге натискання (як в iOS): спрацьовує через 450 мс, якщо палець не зрушив.
 * Звичайний тап при цьому теж працює (onTap).
 */
export function useLongPress(onLongPress: (target: HTMLElement) => void, onTap?: () => void) {
  const timer = useRef<number | undefined>(undefined)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)

  const clear = () => {
    window.clearTimeout(timer.current)
    timer.current = undefined
  }

  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return
      fired.current = false
      start.current = { x: e.clientX, y: e.clientY }
      const target = e.currentTarget
      clear()
      timer.current = window.setTimeout(() => {
        fired.current = true
        navigator.vibrate?.(10) // на iPhone вібрація з вебу недоступна, але не заважає
        onLongPress(target)
      }, 450)
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!start.current) return
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) {
        clear()
        start.current = null
      }
    },
    onPointerUp: () => {
      const wasPress = start.current && !fired.current
      clear()
      start.current = null
      if (wasPress) onTap?.()
    },
    onPointerCancel: () => {
      clear()
      start.current = null
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  }
}

/** Значення з prefers-reduced-motion */
export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
