import { prefersReducedMotion } from '../lib/hooks'

/**
 * Анімація «обкладинка ↔ книжка» (спрощений shared element transition):
 * копія обкладинки летить з місця в бібліотеці й рівномірно збільшується,
 * доки не заповнить екран; потім під нею з'являється текст.
 * При закритті — навпаки. Масштаб рівномірний, тож обкладинка не розтягується.
 */

function fullScreenTransform(rect: DOMRect) {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const scale = Math.max(vw / rect.width, vh / rect.height)
  // центруємо збільшену обкладинку на екрані
  const x = (vw - rect.width * scale) / 2 - rect.left
  const y = (vh - rect.height * scale) / 2 - rect.top
  return `translate(${x}px, ${y}px) scale(${scale})`
}

const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'

/** Летимо з rect на весь екран. Повертає Promise, коли обкладинка заповнила екран. */
export async function flyOpen(fly: HTMLElement, rect: DOMRect) {
  place(fly, rect)
  if (prefersReducedMotion()) return
  await fly.animate([{ transform: 'none' }, { transform: fullScreenTransform(rect) }], { duration: 480, easing: EASE, fill: 'forwards' }).finished
}

/** Летимо з повного екрана назад у rect. */
export async function flyClose(fly: HTMLElement, rect: DOMRect) {
  place(fly, rect)
  if (prefersReducedMotion()) return
  const full = fullScreenTransform(rect)
  await fly.animate([{ transform: full, opacity: 0 }, { transform: full, opacity: 1, offset: 0.25 }, { transform: 'none', opacity: 1 }], {
    duration: 520,
    easing: EASE,
    fill: 'forwards',
  }).finished
}

export async function fadeOut(el: HTMLElement, duration = 220) {
  if (prefersReducedMotion()) return
  await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: 'ease-out', fill: 'forwards' }).finished
}

function place(fly: HTMLElement, rect: DOMRect) {
  Object.assign(fly.style, {
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  })
}
