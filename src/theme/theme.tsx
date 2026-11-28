import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

/**
 * Тема застосунку: «Як у системі» / «Світла» / «Темна».
 *
 * Вибір зберігається в localStorage (а не в IndexedDB), бо його треба прочитати
 * СИНХРОННО ще до першого малювання — це робить маленький скрипт в index.html.
 * Тут ми лише реагуємо на зміни під час роботи.
 */
export type ThemePref = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'abooks.theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')

/** Кольори статус-бару / theme-color для кожної теми (збігаються з --bg у CSS). */
export const THEME_COLORS: Record<ResolvedTheme, string> = { light: '#ffffff', dark: '#000000' }

function readPref(): ThemePref {
  const v = localStorage.getItem(STORAGE_KEY)
  return v === 'light' || v === 'dark' ? v : 'system'
}

function resolve(pref: ThemePref): ResolvedTheme {
  if (pref === 'system') return media.matches ? 'dark' : 'light'
  return pref
}

/** Застосовує тему до <html> і до кольору статус-бару iPhone. */
function apply(theme: ResolvedTheme, animate: boolean) {
  const root = document.documentElement
  if (animate) {
    // Плавна зміна кольорів лише під час перемикання (а не при завантаженні).
    root.classList.add('theme-transition')
    window.setTimeout(() => root.classList.remove('theme-transition'), 400)
  }
  root.dataset.theme = theme
  root.style.colorScheme = theme
  root.style.backgroundColor = THEME_COLORS[theme]
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme])
}

interface ThemeCtx {
  pref: ThemePref
  theme: ResolvedTheme
  setPref: (p: ThemePref) => void
  /** Швидкий перемикач світла ↔ темна (іконка сонця/місяця) */
  toggle: () => void
}

const Ctx = createContext<ThemeCtx | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(readPref)
  const [theme, setTheme] = useState<ResolvedTheme>(() => resolve(readPref()))

  const setPref = useCallback((p: ThemePref) => {
    localStorage.setItem(STORAGE_KEY, p)
    setPrefState(p)
    const t = resolve(p)
    setTheme(t)
    apply(t, true)
  }, [])

  // Якщо обрано «Як у системі» — стежимо за зміною теми iPhone.
  useEffect(() => {
    if (pref !== 'system') return
    const onChange = () => {
      const t = resolve('system')
      setTheme(t)
      apply(t, true)
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [pref])

  const toggle = useCallback(() => setPref(theme === 'dark' ? 'light' : 'dark'), [theme, setPref])

  return <Ctx.Provider value={{ pref, theme, setPref, toggle }}>{children}</Ctx.Provider>
}

export function useTheme() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useTheme має використовуватись усередині ThemeProvider')
  return v
}
