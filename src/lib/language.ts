/**
 * Мови книжок: автоматичне визначення за текстом і короткі позначки (УКР, РОС, ENG…).
 */

const LABELS: Record<string, string> = {
  uk: 'УКР',
  ru: 'РОС',
  en: 'ENG',
  de: 'DEU',
  fr: 'FRA',
  es: 'ESP',
  it: 'ITA',
  pl: 'POL',
  be: 'БІЛ',
  cs: 'CES',
  la: 'LAT',
}

export const LANGUAGE_NAMES: Record<string, string> = {
  uk: 'Українська',
  ru: 'Російська',
  en: 'Англійська',
  de: 'Німецька',
  fr: 'Французька',
  es: 'Іспанська',
  it: 'Італійська',
  pl: 'Польська',
  be: 'Білоруська',
  cs: 'Чеська',
  la: 'Латина',
}

export function languageLabel(code: string): string {
  return LABELS[code] ?? code.toUpperCase().slice(0, 3)
}

export function languageName(code: string): string {
  return LANGUAGE_NAMES[code] ?? code.toUpperCase()
}

/** "uk-UA" → "uk", "rus" → "ru" */
export function normalizeLangCode(raw: string | null | undefined): string | null {
  if (!raw) return null
  const c = raw.trim().toLowerCase().split(/[-_]/)[0]
  const map3: Record<string, string> = { ukr: 'uk', rus: 'ru', eng: 'en', ger: 'de', deu: 'de', fre: 'fr', fra: 'fr', pol: 'pl', spa: 'es', ita: 'it' }
  if (map3[c]) return map3[c]
  return /^[a-z]{2}$/.test(c) ? c : null
}

function count(text: string, re: RegExp) {
  return text.match(re)?.length ?? 0
}

/**
 * Визначення мови за зразком тексту. Простий, але надійний для наших випадків підхід:
 * - кирилиця: українські літери (і ї є ґ) проти російських (ы э ъ ё);
 * - латиниця: характерні літери та найчастіші слова.
 */
export function detectLanguage(sample: string): string {
  const text = sample.slice(0, 50_000).toLowerCase()
  const cyr = count(text, /[а-яёіїєґ]/g)
  const lat = count(text, /[a-z]/g)

  if (cyr >= lat) {
    const uk = count(text, /[іїєґ]/g)
    const ru = count(text, /[ыэъё]/g)
    if (uk === 0 && ru === 0) return 'uk'
    // "і" трапляється й у білоруській; "ў" — лише білоруська
    if (count(text, /ў/g) > 5) return 'be'
    return uk >= ru ? 'uk' : 'ru'
  }

  if (count(text, /[ąęłśżźćń]/g) > 10) return 'pl'
  if (count(text, /[ěřůčš]/g) > 10) return 'cs'
  const words = (re: RegExp) => count(text, re)
  const scores: Record<string, number> = {
    en: words(/\b(the|and|of|to|is|was|that|with)\b/g),
    de: words(/\b(der|die|und|das|ist|nicht|ich|mit)\b/g) + count(text, /ß/g) * 3,
    fr: words(/\b(le|la|les|et|est|une|des|que|pas)\b/g),
    es: words(/\b(el|los|las|y|que|una|por|con|pero)\b/g) + count(text, /ñ/g) * 3,
    it: words(/\b(il|che|non|una|per|sono|della|gli)\b/g),
  }
  return Object.entries(scores).sort((a, b) => b[1] - a[1])[0][0]
}
