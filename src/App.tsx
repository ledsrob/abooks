import { useEffect, useState } from 'react'
import { INSTALL_HINT_KEY, InstallHint, isIosBrowser } from './components/InstallHint'
import { TabBar, type TabId } from './components/TabBar'
import { ToastProvider } from './components/Toast'
import { requestPersistentStorage } from './db/db'
import type { Book } from './db/types'
import { Reader } from './reader/Reader'
import { LibraryScreen } from './screens/library/Library'
import { ProfileScreen } from './screens/Profile'
import { WishlistScreen } from './screens/Wishlist'
import { ThemeProvider } from './theme/theme'

/**
 * Корінь застосунку: три вкладки + читалка поверх них.
 * Усі вкладки лишаються в DOM (просто приховані), тож при перемиканні
 * кожна пам'ятає, де її прокрутили.
 */
export default function App() {
  const [tab, setTab] = useState<TabId>('library')
  const [reading, setReading] = useState<{ book: Book; origin: HTMLElement | null } | null>(null)
  const [installOpen, setInstallOpen] = useState(false)

  useEffect(() => {
    // Просимо постійне сховище одразу (у застосунку з початкового екрана iOS зазвичай погоджується)
    requestPersistentStorage()
    // Перше відкриття в Safari на iPhone — показуємо, як встановити
    if (isIosBrowser() && !localStorage.getItem(INSTALL_HINT_KEY)) {
      const t = window.setTimeout(() => setInstallOpen(true), 700)
      return () => window.clearTimeout(t)
    }
  }, [])

  return (
    <ThemeProvider>
      <ToastProvider>
        <main className="app">
          <LibraryScreen hidden={tab !== 'library'} onOpenBook={(book, origin) => setReading({ book, origin })} />
          <WishlistScreen hidden={tab !== 'wishlist'} />
          <ProfileScreen hidden={tab !== 'profile'} onShowInstall={() => setInstallOpen(true)} />
        </main>
        <TabBar active={tab} onChange={setTab} />

        {reading && (
          <Reader
            key={reading.book.id}
            bookId={reading.book.id}
            initialBook={reading.book}
            origin={reading.origin}
            onClose={() => setReading(null)}
          />
        )}

        <InstallHint
          open={installOpen}
          onClose={() => {
            localStorage.setItem(INSTALL_HINT_KEY, '1')
            setInstallOpen(false)
          }}
        />
      </ToastProvider>
    </ThemeProvider>
  )
}
