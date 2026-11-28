import { CircleUserRound, Library, Star } from 'lucide-react'
import './TabBar.css'

export type TabId = 'library' | 'wishlist' | 'profile'

const TABS: { id: TabId; label: string; Icon: typeof Library }[] = [
  { id: 'library', label: 'Бібліотека', Icon: Library },
  { id: 'wishlist', label: 'Бажані', Icon: Star },
  { id: 'profile', label: 'Профіль', Icon: CircleUserRound },
]

/** Нижня панель вкладок: напівпрозора, з розмиттям фону, тонкі контурні іконки. */
export function TabBar({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  return (
    <nav className="tabbar" aria-label="Вкладки">
      {TABS.map(({ id, label, Icon }) => (
        <button
          key={id}
          className={'tabbar__item' + (active === id ? ' is-active' : '')}
          onClick={() => onChange(id)}
          aria-current={active === id ? 'page' : undefined}
        >
          <Icon size={25} strokeWidth={active === id ? 2 : 1.6} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}
