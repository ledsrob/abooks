import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Коротке повідомлення внизу екрана («Книжку додано», помилки імпорту…). */
const Ctx = createContext<(msg: string) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<{ text: string; key: number } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback((text: string) => {
    window.clearTimeout(timer.current)
    setMsg({ text, key: Date.now() })
    timer.current = window.setTimeout(() => setMsg(null), Math.min(2500 + text.length * 40, 7000))
  }, [])
  return (
    <Ctx.Provider value={show}>
      {children}
      {msg &&
        createPortal(
          <div className="toast" key={msg.key} role="status" onClick={() => setMsg(null)}>
            {msg.text}
          </div>,
          document.body,
        )}
    </Ctx.Provider>
  )
}

export const useToast = () => useContext(Ctx)
