import { useEffect, useRef, useState } from 'react'
import {
  Cake,
  ChevronDown,
  Dumbbell,
  Flame,
  Gamepad2,
  Gift,
  Headphones,
  Heart,
  Laugh,
  PartyPopper,
  Pizza,
  Rocket,
  Sparkles,
  Wallet,
  Wind,
} from 'lucide-react'
import Balloons from './Balloons.jsx'
import Confetti from './Confetti.jsx'
import SoundToggle from './SoundToggle.jsx'
import sound from './sound.js'
import { smoothScrollTo, smoothScrollToElement } from './smoothScroll.js'

const FULL_NAME = 'Adriane Fabian'
const NICKNAME = 'Aid'
const AGE = 20
const DIGITS = String(AGE).split('')
const CANDLES = DIGITS.length

const WISHES = [
  { Icon: Gamepad2, text: 'More wins than losses' },
  { Icon: Pizza, text: 'Good food, often' },
  { Icon: Laugh, text: 'Plenty of laughs' },
  { Icon: Rocket, text: 'Whatever you’re chasing, you get it' },
  { Icon: Dumbbell, text: 'Health and good vibes' },
  { Icon: Wallet, text: 'A wallet that stays full' },
]

export default function App() {
  const [lit, setLit] = useState(Array(CANDLES).fill(true))
  const [celebrate, setCelebrate] = useState(false)
  const [burst, setBurst] = useState(0)
  // 'checking' → trying autoplay, 'gate' → browser blocked it, show the gift screen, 'open' → in
  const [intro, setIntro] = useState(sound.muted ? 'open' : 'checking')
  const messageRef = useRef(null)

  const allOut = lit.every((l) => !l)

  // play music right away if the browser allows it; otherwise show the gift screen
  useEffect(() => {
    if (intro !== 'checking') return
    let alive = true
    sound.tryAutoplay().then((ok) => alive && setIntro(ok ? 'open' : 'gate'))
    return () => {
      alive = false
    }
  }, [intro])

  const openGift = () => {
    sound.unlock()
    setBurst((b) => b + 1)
    setIntro('open')
  }

  // fallback: any tap/key also starts the music
  useEffect(() => {
    // iOS only counts a finished tap (click / touchend), not pointerdown, as permission for audio
    const events = ['click', 'touchend', 'keydown']
    const unlock = () => {
      sound.unlock()
      if (sound.running) events.forEach((e) => window.removeEventListener(e, unlock))
    }
    events.forEach((e) => window.addEventListener(e, unlock))
    return () => events.forEach((e) => window.removeEventListener(e, unlock))
  }, [])

  useEffect(() => {
    if (allOut && !celebrate) {
      setCelebrate(true)
      setBurst((b) => b + 1)
      sound.celebrate()
      // let the confetti and fanfare land first, then glide down to the letter
      setTimeout(() => {
        smoothScrollToElement(messageRef.current, { duration: 1800 })
      }, 1100)
    }
  }, [allOut, celebrate])

  const blowCandle = (i) => {
    sound.blow()
    setLit((prev) => prev.map((l, idx) => (idx === i ? false : l)))
  }

  const blowAll = () => {
    sound.blowAll()
    setLit(Array(CANDLES).fill(false))
  }

  const moreConfetti = () => {
    sound.confetti()
    setBurst((b) => b + 1)
  }

  const relight = () => {
    sound.relight()
    setLit(Array(CANDLES).fill(true))
    setCelebrate(false)
    smoothScrollTo(0, 1400)
  }

  return (
    <main className="page">
      <Confetti trigger={burst} />
      <Balloons />
      <SoundToggle />

      <div className={`intro ${intro}`} aria-hidden={intro === 'open'}>
        <div className="intro-inner">
          <div className="gift">
            <Gift size={64} strokeWidth={1.5} />
          </div>
          <p className="intro-hey">Hey {NICKNAME},</p>
          <p className="intro-sub">something’s here for you</p>
          <button className="btn intro-btn" onClick={openGift} tabIndex={intro === 'gate' ? 0 : -1}>
            Open
          </button>
          <p className="intro-note">
            <Headphones className="icon" /> sound on
          </p>
        </div>
      </div>

      <section className="hero">
        <p className="eyebrow">today is a special day for</p>
        <h1 className="title">
          Happy 20th,
          <span className="nickname">{NICKNAME}!</span>
        </h1>
        <p className="fullname">{FULL_NAME}</p>

        <div className="cake-wrap">
          <div className="candles">
            {lit.map((isLit, i) => (
              <button
                key={i}
                className={`candle number ${isLit ? 'lit' : 'out'}`}
                onClick={() => blowCandle(i)}
                aria-label={isLit ? `Blow out the ${DIGITS[i]} candle` : `The ${DIGITS[i]} candle is out`}
                disabled={!isLit}
              >
                <span className="flame" />
                <span className="smoke" />
                <span className="digit">{DIGITS[i]}</span>
              </button>
            ))}
          </div>
          <div className="cake">
            <div className="tier top"><span className="drip" /></div>
            <div className="tier bottom"><span className="drip" /></div>
            <div className="plate" />
          </div>
        </div>

        {/* both states share one slot (stacked), so the layout never changes size */}
        <div className="hint-area">
          <div className={`hint ${celebrate ? 'hidden' : ''}`} aria-hidden={celebrate}>
            <p>Make a wish, {NICKNAME}, then tap the candles to blow them out <Wind className="icon" /></p>
            <button className="btn ghost" onClick={blowAll} tabIndex={celebrate ? -1 : 0}>
              Blow them all at once
            </button>
          </div>
          <p className={`hint done ${celebrate ? '' : 'hidden'}`} aria-hidden={!celebrate}>
            <PartyPopper className="icon" /> Wish made! Scroll down <ChevronDown className="icon" />
          </p>
        </div>
      </section>

      <section ref={messageRef} className={`message ${celebrate ? 'show' : ''}`}>
        <div className="card">
          <h2>For {NICKNAME},</h2>
          <p>
            Happy birthday best jungler! Bente na lala, pede n makolong.
          </p>
          <p>
            Hope this year treats you well. Have a good one and just enjoy life.
          </p>
          <p className="sign">— Kurt</p>
        </div>

        <h3 className="wishes-title">For year 20…</h3>
        <ul className="wishes">
          {WISHES.map((w, i) => (
            <li key={i} style={{ '--d': `${i * 90}ms` }}>
              <span className="wish-icon"><w.Icon size={22} strokeWidth={2} /></span>
              <span>{w.text}</span>
            </li>
          ))}
        </ul>

        <div className="actions">
          <button className="btn" onClick={moreConfetti}><Sparkles className="icon" /> More confetti</button>
          <button className="btn ghost" onClick={relight}><Flame className="icon" /> Relight the candles</button>
        </div>
      </section>

      <footer className="footer">Made with <Heart className="icon heart" /> for {FULL_NAME}</footer>
    </main>
  )
}
