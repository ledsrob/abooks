import { useEffect, useRef, type ReactNode } from 'react'
import './Screen.css'

/**
 * Екран вкладки з великим заголовком у стилі iOS (Large Title):
 * при прокручуванні великий заголовок зникає під напівпрозорою панеллю,
 * а в ній з'являється компактний заголовок по центру.
 * Значення пишемо прямо в CSS-змінні (без перерендеру React) — так плавніше.
 */
export function Screen({
  title,
  actions,
  children,
  hidden,
}: {
  title: string
  actions?: ReactNode
  children: ReactNode
  hidden?: boolean
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = scrollRef.current
    const root = rootRef.current
    if (!el || !root) return
    let frame = 0
    const update = () => {
      frame = 0
      const y = el.scrollTop
      // 0 → великий заголовок видно; 1 → компактний заголовок у панелі
      const t = Math.min(Math.max((y - 18) / 22, 0), 1)
      root.style.setProperty('--collapse', String(t))
      // Потяг униз (y < 0 на iPhone) — великий заголовок ледь збільшується
      root.style.setProperty('--pull', String(Math.min(Math.max(-y, 0), 80)))
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <div className="screen" ref={rootRef} hidden={hidden}>
      <header className="screen__bar">
        <div className="screen__bar-title">{title}</div>
        <div className="screen__bar-actions">{actions}</div>
      </header>
      <div className="screen__scroll" ref={scrollRef}>
        <h1 className="screen__large-title">{title}</h1>
        <div className="screen__content">{children}</div>
      </div>
    </div>
  )
}
