import { useEffect, useRef } from 'react'

const COLORS = ['#dc1f26', '#ff4d52', '#c3121b', '#8b0000', '#ff6b6f', '#ffffff', '#1a1a1a']

export default function Confetti({ trigger }) {
  const canvasRef = useRef(null)
  const pieces = useRef([])
  const frame = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const resize = () => {
      canvas.width = window.innerWidth * devicePixelRatio
      canvas.height = window.innerHeight * devicePixelRatio
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('resize', resize)
      cancelAnimationFrame(frame.current)
    }
  }, [])

  useEffect(() => {
    if (!trigger) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const w = window.innerWidth
    const h = window.innerHeight
    const count = Math.min(220, Math.floor(w / 4))
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0
      pieces.current.push({
        x: fromLeft ? 0 : w,
        y: h * 0.7,
        vx: (fromLeft ? 1 : -1) * (4 + Math.random() * 9),
        vy: -(10 + Math.random() * 12),
        size: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        shape: Math.random() > 0.5 ? 'rect' : 'circle',
      })
    }

    const ctx = canvasRef.current.getContext('2d')
    const tick = () => {
      ctx.clearRect(0, 0, w, h)
      pieces.current = pieces.current.filter((p) => p.y < h + 40)
      for (const p of pieces.current) {
        p.vy += 0.35
        p.vx *= 0.99
        p.x += p.vx
        p.y += p.vy
        p.rot += p.vr
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        if (p.shape === 'rect') ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
        else {
          ctx.beginPath()
          ctx.arc(0, 0, p.size / 3, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
      }
      if (pieces.current.length) frame.current = requestAnimationFrame(tick)
    }
    cancelAnimationFrame(frame.current)
    tick()
  }, [trigger])

  return <canvas ref={canvasRef} className="confetti" aria-hidden="true" />
}
