import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import './ContextMenu.css'

export interface MenuAction {
  label: string
  icon?: ReactNode
  danger?: boolean
  checked?: boolean
  onSelect: () => void
}

/**
 * Контекстне меню після довгого натискання (як в iOS):
 * фон розмивається, обкладинка трохи збільшується на своєму місці, під нею — меню.
 */
export function ContextMenu({
  anchor,
  preview,
  actions,
  onClose,
}: {
  anchor: DOMRect
  preview: ReactNode
  actions: MenuAction[][]
  onClose: () => void
}) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
  }, [])

  const close = (then?: () => void) => {
    setShown(false)
    window.setTimeout(() => {
      onClose()
      then?.()
    }, 220)
  }

  // Меню під обкладинкою, а якщо внизу мало місця — над нею.
  const menuHeight = actions.flat().length * 46 + (actions.length - 1) * 8 + 10
  const vh = window.innerHeight
  const below = anchor.bottom + 12 + menuHeight < vh - 20
  const menuWidth = Math.min(250, window.innerWidth - 32)
  const left = Math.min(Math.max(anchor.left, 16), window.innerWidth - menuWidth - 16)
  // Якщо меню не влазить ні знизу, ні зверху — зсуваємо обкладинку
  const shiftY = below ? 0 : Math.max(0, menuHeight + 32 - anchor.top)

  return createPortal(
    <div className={'ctx-root' + (shown ? ' is-open' : '')} onClick={() => close()}>
      <div className="ctx-backdrop" />
      <div
        className="ctx-preview"
        style={{ left: anchor.left, top: anchor.top + shiftY, width: anchor.width, height: anchor.height }}
      >
        {preview}
      </div>
      <div
        className="ctx-menu"
        style={{
          left,
          width: menuWidth,
          top: below ? anchor.bottom + 12 + shiftY : undefined,
          bottom: below ? undefined : vh - anchor.top - shiftY + 12,
          transformOrigin: below ? 'top left' : 'bottom left',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {actions.map((group, gi) => (
          <div className="ctx-group" key={gi}>
            {group.map((a) => (
              <button key={a.label} className={'ctx-item' + (a.danger ? ' is-danger' : '')} onClick={() => close(a.onSelect)}>
                <span>{a.label}</span>
                <span className="ctx-item__icon">{a.checked ? '✓' : a.icon}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>,
    document.body,
  )
}
