import { useState } from 'react'

// mostly glossy black, with some red ones mixed in
const STYLES = [
  { c: '#0a0a0a', rim: 'rgba(220, 31, 38, 0.6)', weight: 5 },
  { c: '#1c1c1c', rim: 'rgba(255, 255, 255, 0.18)', weight: 3 },
  { c: '#c3121b', rim: 'rgba(255, 107, 111, 0.55)', weight: 2 },
  { c: '#7a0a0f', rim: 'rgba(255, 77, 82, 0.4)', weight: 1 },
  { c: '#2a2a2a', rim: 'rgba(220, 31, 38, 0.45)', weight: 1 },
]
const POOL = STYLES.flatMap((s) => Array(s.weight).fill(s))
const COUNT = 9

const rand = (min, max) => min + Math.random() * (max - min)

function makeBalloon(firstRun) {
  const rise = rand(13, 26)
  return {
    left: rand(1, 94),
    size: rand(38, 74),
    style: POOL[Math.floor(Math.random() * POOL.length)],
    rise,
    // first batch starts mid-flight so the screen isn't empty; later ones wait a random gap
    delay: firstRun ? -rand(0, rise) : rand(0, 6),
    sway: rand(12, 45) * (Math.random() > 0.5 ? 1 : -1),
    swayDur: rand(2.5, 5.5),
    tilt: rand(3, 10),
    opacity: rand(0.6, 0.95),
  }
}

function Balloon() {
  const [state, setState] = useState(() => ({ key: 0, ...makeBalloon(true) }))
  const b = state

  return (
    <span
      key={b.key}
      className="balloon"
      onAnimationEnd={(e) => {
        if (e.animationName !== 'balloon-rise') return
        setState((s) => ({ key: s.key + 1, ...makeBalloon(false) }))
      }}
      style={{
        left: `${b.left}%`,
        '--size': `${b.size}px`,
        animationDuration: `${b.rise}s`,
        animationDelay: `${b.delay}s`,
        opacity: b.opacity,
      }}
    >
      <span
        className="balloon-body"
        style={{
          '--c': b.style.c,
          '--rim': b.style.rim,
          '--sway': `${b.sway}px`,
          '--tilt': `${b.tilt}deg`,
          animationDuration: `${b.swayDur}s`,
        }}
      />
    </span>
  )
}

export default function Balloons() {
  return (
    <div className="balloons" aria-hidden="true">
      {Array.from({ length: COUNT }, (_, i) => (
        <Balloon key={i} />
      ))}
    </div>
  )
}
