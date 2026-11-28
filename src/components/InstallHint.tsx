import { PillButton } from './controls'
import { BottomSheet } from './BottomSheet'
import './InstallHint.css'

/** Чи відкрито на iPhone/iPad у Safari (а не з початкового екрана). */
export function isIosBrowser(): boolean {
  const ua = navigator.userAgent
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return ios && !isStandalone()
}

export function isStandalone(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches
}

export const INSTALL_HINT_KEY = 'abooks.installHintSeen'

/**
 * Підказка «Поділитися → На початковий екран».
 * Важливо: на iPhone дані Safari і дані застосунку з початкового екрана — це
 * ДВА РІЗНІ сховища. Тому краще встановити застосунок ще до того, як додавати книжки.
 */
export function InstallHint({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Встановіть ABooks">
      <div className="install">
        <p className="install__lead">Додайте ABooks на початковий екран — він працюватиме як звичайний застосунок, зокрема без інтернету.</p>

        <ol className="install__steps">
          <li>
            <span className="install__icon">
              {/* Іконка «Поділитися»: квадрат зі стрілкою вгору */}
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3v12M8 7l4-4 4 4" />
                <path d="M7 10H5.5A1.5 1.5 0 0 0 4 11.5v8A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5H17" />
              </svg>
            </span>
            <span>
              Натисніть <b>«Поділитися»</b> на панелі Safari (внизу або вгорі екрана)
            </span>
          </li>
          <li>
            <span className="install__icon">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <rect x="4" y="4" width="16" height="16" rx="4" />
                <path d="M12 8.5v7M8.5 12h7" />
              </svg>
            </span>
            <span>
              Прогорніть униз і виберіть <b>«На початковий екран»</b>
            </span>
          </li>
          <li>
            <span className="install__icon install__icon--app">
              <img src={`${import.meta.env.BASE_URL}pwa-64x64.png`} alt="" width={30} height={30} />
            </span>
            <span>
              Натисніть <b>«Додати»</b> і відкривайте ABooks з іконки
            </span>
          </li>
        </ol>

        <div className="install__note">
          <b>Чому це важливо.</b> Так iPhone зберігає книжки й прогрес надійніше. Дані в Safari і в застосунку з початкового екрана окремі, тож
          краще встановити ABooks <i>до того</i>, як додавати книжки.
        </div>

        <PillButton onClick={onClose}>Зрозуміло</PillButton>
      </div>
    </BottomSheet>
  )
}
