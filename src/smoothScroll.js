// Gentle eased scroll (slower and smoother than the browser's built-in smooth scroll).
// Stops if the person scrolls themselves, so it never fights them.

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

let cancelCurrent = null

export function smoothScrollTo(targetY, duration = 1600) {
  cancelCurrent?.()

  const startY = window.scrollY
  const maxY = document.documentElement.scrollHeight - window.innerHeight
  const endY = Math.max(0, Math.min(targetY, maxY))
  const distance = endY - startY

  if (Math.abs(distance) < 2) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo(0, endY)
    return
  }

  let frame
  let start = null
  const stop = () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('wheel', stop)
    window.removeEventListener('touchstart', stop)
    window.removeEventListener('keydown', stop)
    cancelCurrent = null
  }

  const step = (now) => {
    if (start === null) start = now
    const t = Math.min(1, (now - start) / duration)
    window.scrollTo(0, startY + distance * easeInOutCubic(t))
    if (t < 1) frame = requestAnimationFrame(step)
    else stop()
  }

  window.addEventListener('wheel', stop, { passive: true })
  window.addEventListener('touchstart', stop, { passive: true })
  window.addEventListener('keydown', stop)
  cancelCurrent = stop
  frame = requestAnimationFrame(step)
}

export function smoothScrollToElement(el, { offset = 24, duration } = {}) {
  if (!el) return
  const y = el.getBoundingClientRect().top + window.scrollY - offset
  smoothScrollTo(y, duration)
}
