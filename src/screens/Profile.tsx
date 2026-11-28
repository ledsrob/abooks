import { useLiveQuery } from 'dexie-react-hooks'
import { HardDrive, Moon, Smartphone, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Segmented } from '../components/controls'
import { isStandalone } from '../components/InstallHint'
import { Screen } from '../components/Screen'
import { db, requestPersistentStorage } from '../db/db'
import { useTheme, type ThemePref } from '../theme/theme'
import './Profile.css'

function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} КБ`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} МБ`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} ГБ`
}

/**
 * Профіль (етап 1): тема застосунку і стан сховища.
 * Статистика, трофеї, ціль на рік і резервна копія з'являться на етапі 4.
 */
export function ProfileScreen({ hidden, onShowInstall }: { hidden: boolean; onShowInstall: () => void }) {
  const { pref, theme, setPref, toggle } = useTheme()
  const stats = useLiveQuery(async () => {
    const books = await db.books.toArray()
    return {
      total: books.length,
      reading: books.filter((b) => b.status === 'reading').length,
      finished: books.filter((b) => b.status === 'finished').length,
    }
  }, [])
  const [storage, setStorage] = useState<{ persisted: boolean; usage?: number; quota?: number }>()

  useEffect(() => {
    if (hidden) return
    ;(async () => {
      const persisted = (await navigator.storage?.persisted?.()) ?? false
      const est = await navigator.storage?.estimate?.()
      setStorage({ persisted, usage: est?.usage, quota: est?.quota })
    })()
  }, [hidden])

  const askPersist = async () => {
    const ok = await requestPersistentStorage()
    setStorage((s) => ({ ...(s ?? {}), persisted: ok }))
  }

  const actions = (
    <button className="bar-button" onClick={toggle} aria-label={theme === 'dark' ? 'Світла тема' : 'Темна тема'}>
      {theme === 'dark' ? <Sun size={22} /> : <Moon size={22} />}
    </button>
  )

  return (
    <Screen title="Профіль" actions={actions} hidden={hidden}>
      <div className="stat-cards">
        <div className="stat-card">
          <div className="stat-card__value">{stats?.total ?? 0}</div>
          <div className="stat-card__label">у бібліотеці</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__value">{stats?.reading ?? 0}</div>
          <div className="stat-card__label">читаю</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__value">{stats?.finished ?? 0}</div>
          <div className="stat-card__label">прочитано</div>
        </div>
      </div>
      <p className="group-footer profile-soon">Хвилини читання, серії днів, ціль на рік і трофеї з’являться на етапі 4.</p>

      <div className="profile-group">
        <div className="group-caption">Налаштування</div>
        <div className="list-group">
          <div className="list-row list-row--stacked">
            <span className="list-row__label">Тема</span>
            <Segmented<ThemePref>
              ariaLabel="Тема"
              value={pref}
              onChange={setPref}
              options={[
                { value: 'system', label: 'Як у системі' },
                { value: 'light', label: 'Світла' },
                { value: 'dark', label: 'Темна' },
              ]}
            />
          </div>
        </div>
      </div>

      <div className="profile-group">
        <div className="group-caption">Сховище</div>
        <div className="list-group">
          <div className="list-row">
            <span className="list-row__icon">
              <HardDrive size={20} />
            </span>
            <span className="list-row__label">
              Постійне сховище
              <small>{storage?.persisted ? 'Увімкнено — браузер не видалятиме дані сам' : 'Не підтверджено браузером'}</small>
            </span>
            {!storage?.persisted && (
              <button className="profile-link" onClick={askPersist}>
                Запитати
              </button>
            )}
          </div>
          {storage?.usage !== undefined && (
            <div className="list-row">
              <span className="list-row__label">Використано</span>
              <span className="profile-value">{formatBytes(storage.usage)}</span>
            </div>
          )}
          {!isStandalone() && (
            <button className="list-row" onClick={onShowInstall}>
              <span className="list-row__icon">
                <Smartphone size={20} />
              </span>
              <span className="list-row__label">Як встановити на iPhone</span>
            </button>
          )}
        </div>
        <p className="group-footer">Експорт і імпорт резервної копії з’являться на етапі 4.</p>
      </div>

      <p className="profile-version">ABooks {__APP_VERSION__}</p>
    </Screen>
  )
}
