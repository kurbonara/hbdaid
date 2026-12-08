// All audio is synthesized with the Web Audio API — no files to load or license.
// Browsers only allow audio after a user gesture, so call unlock() from one.

const STORAGE_KEY = 'hbd-aid-muted'

let ctx = null
let master, musicBus, sfxBus, reverb
let noiseBuf = null
let muted = typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) === '1'
let unlocked = false
const listeners = new Set()

/* ---------------- setup ---------------- */

function makeImpulse(seconds, decay) {
  const rate = ctx.sampleRate
  const len = Math.floor(rate * seconds)
  const buf = ctx.createBuffer(2, len, rate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay)
  }
  return buf
}

function ensure() {
  if (ctx) return ctx
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ctx = new AC()

  master = ctx.createGain()
  master.gain.value = muted ? 0 : 0.9
  master.connect(ctx.destination)

  reverb = ctx.createConvolver()
  reverb.buffer = makeImpulse(2.4, 2.6)
  const wet = ctx.createGain()
  wet.gain.value = 0.28
  reverb.connect(wet).connect(master)

  musicBus = ctx.createGain()
  musicBus.gain.value = 0.32
  musicBus.connect(master)
  musicBus.connect(reverb)

  sfxBus = ctx.createGain()
  sfxBus.gain.value = 0.75
  sfxBus.connect(master)
  sfxBus.connect(reverb)

  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1

  ctx.onstatechange = emit

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return
    if (document.hidden) {
      ctx.suspend()
      keepAlive?.pause()
    } else if (!muted && unlocked) {
      ctx.resume()
      keepAlive?.play().catch(() => {})
    }
  })
  return ctx
}

/* ---------------- iPhone / iPad fixes ----------------
 * 1. iOS only unlocks audio on a real tap (finger lifted), and only while ctx.resume() is called
 *    inside that tap — so unlock() must be safe to call again until audio is truly running.
 * 2. The ring/silent switch mutes Web Audio. Asking for the "playback" audio session (iOS 17+)
 *    and playing a silent <audio> loop (older iOS) makes the page behave like a music player,
 *    which ignores the silent switch.
 */

let keepAlive = null

function silentWavUrl() {
  const rate = 8000
  const len = rate / 2
  const buf = new ArrayBuffer(44 + len)
  const v = new DataView(buf)
  const str = (o, txt) => [...txt].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + len, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate, true)
  v.setUint16(32, 1, true)
  v.setUint16(34, 8, true)
  str(36, 'data')
  v.setUint32(40, len, true)
  for (let i = 0; i < len; i++) v.setUint8(44 + i, 128)
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
}

function unlockMobile() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback'
  } catch {
    /* not supported */
  }
  if (!keepAlive) {
    keepAlive = new Audio(silentWavUrl())
    keepAlive.loop = true
    keepAlive.preload = 'auto'
    keepAlive.setAttribute('playsinline', '')
  }
  keepAlive.play().catch(() => {})
  // classic iOS unlock: play one silent sample inside the tap
  const b = ctx.createBuffer(1, 1, 22050)
  const src = ctx.createBufferSource()
  src.buffer = b
  src.connect(ctx.destination)
  src.start(0)
  if (ctx.state !== 'running') ctx.resume().catch(() => {})
}

const freq = (midi) => 440 * Math.pow(2, (midi - 69) / 12)
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const n = (name) => NOTE[name[0]] + (parseInt(name.slice(1), 10) + 1) * 12

function panner(pan, dest) {
  if (!ctx.createStereoPanner || !pan) return dest
  const p = ctx.createStereoPanner()
  p.pan.value = pan
  p.connect(dest)
  return p
}

/* ---------------- instruments ---------------- */

function musicBox(midi, t, { gain = 0.22, decay = 1.6, dest = musicBus, pan = 0 } = {}) {
  const out = panner(pan, dest)
  const f = freq(midi)
  ;[
    [1, 1],
    [2, 0.32],
    [4, 0.08],
  ].forEach(([mult, g]) => {
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = f * mult
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(gain * g, t + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay / mult ** 0.3)
    osc.connect(env).connect(out)
    osc.start(t)
    osc.stop(t + decay + 0.1)
  })
}

function pad(midis, t, dur, gain = 0.045) {
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 900
  lp.connect(musicBus)
  midis.forEach((m, i) => {
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.value = freq(m)
    osc.detune.value = (i - 1) * 4
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(gain, t + 0.12)
    env.gain.setValueAtTime(gain, t + dur - 0.05)
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.5)
    osc.connect(env).connect(lp)
    osc.start(t)
    osc.stop(t + dur + 0.6)
  })
}

function bass(midi, t, dur) {
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = 'sine'
  osc.frequency.value = freq(midi)
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(0.16, t + 0.02)
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3)
  osc.connect(env).connect(musicBus)
  osc.start(t)
  osc.stop(t + dur + 0.4)
}

function noise(t, dur, { type = 'bandpass', from = 1200, to = 400, q = 0.8, gain = 0.5, attack = 0.05, pan = 0 } = {}) {
  const src = ctx.createBufferSource()
  src.buffer = noiseBuf
  const filter = ctx.createBiquadFilter()
  filter.type = type
  filter.Q.value = q
  filter.frequency.setValueAtTime(from, t)
  filter.frequency.exponentialRampToValueAtTime(to, t + dur)
  const env = ctx.createGain()
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(gain, t + attack)
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(filter).connect(env).connect(panner(pan, sfxBus))
  src.start(t, Math.random())
  src.stop(t + dur + 0.05)
}

function thump(t, { from = 180, to = 55, gain = 0.6, dur = 0.14, pan = 0 } = {}) {
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + dur)
  env.gain.setValueAtTime(gain, t)
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(env).connect(panner(pan, sfxBus))
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

function brass(midis, t, dur, gain = 0.07) {
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(600, t)
  lp.frequency.linearRampToValueAtTime(2600, t + 0.06)
  lp.frequency.exponentialRampToValueAtTime(1200, t + dur)
  lp.connect(sfxBus)
  midis.forEach((m) => {
    ;[-6, 6].forEach((det) => {
      const osc = ctx.createOscillator()
      const env = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.value = freq(m)
      osc.detune.value = det
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(gain, t + 0.03)
      env.gain.setValueAtTime(gain, t + dur * 0.6)
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      osc.connect(env).connect(lp)
      osc.start(t)
      osc.stop(t + dur + 0.05)
    })
  })
}

/* ---------------- background music: "Happy Birthday" (public domain) ---------------- */

const BPM = 92
const BEAT = 60 / BPM
const LOOP_BEATS = 30

const MELODY = [
  [0, 'G4', 0.75], [0.75, 'G4', 0.25], [1, 'A4', 1], [2, 'G4', 1], [3, 'C5', 1], [4, 'B4', 2],
  [6, 'G4', 0.75], [6.75, 'G4', 0.25], [7, 'A4', 1], [8, 'G4', 1], [9, 'D5', 1], [10, 'C5', 2],
  [12, 'G4', 0.75], [12.75, 'G4', 0.25], [13, 'G5', 1], [14, 'E5', 1], [15, 'C5', 1], [16, 'B4', 1], [17, 'A4', 1],
  [18, 'F5', 0.75], [18.75, 'F5', 0.25], [19, 'E5', 1], [20, 'C5', 1], [21, 'D5', 1], [22, 'C5', 2],
]

const CHORDS = [
  [1, ['C3', 'E4', 'G4', 'C4'], 3],
  [4, ['G2', 'D4', 'F4', 'B3'], 3],
  [7, ['G2', 'D4', 'F4', 'B3'], 3],
  [10, ['C3', 'E4', 'G4', 'C4'], 3],
  [13, ['C3', 'E4', 'G4', 'C4'], 3],
  [16, ['F2', 'F4', 'A4', 'C4'], 3],
  [19, ['C3', 'E4', 'G4', 'C4'], 2],
  [21, ['G2', 'D4', 'F4', 'B3'], 1],
  [22, ['C3', 'E4', 'G4', 'C4'], 3],
  [25, ['A2', 'E4', 'A4', 'C4'], 2.5],
  [27.5, ['G2', 'D4', 'G4', 'B3'], 2.5],
]

// soft twinkly arpeggio in the gap at the end of each loop
const OUTRO = [
  [24.5, 'E6'], [25.5, 'C6'], [26.5, 'A5'], [27.5, 'B5'], [28.5, 'D6'], [29.25, 'G5'],
]

const EVENTS = [
  ...MELODY.map(([b, note, d]) => ({ b, kind: 'mel', m: n(note), d })),
  ...CHORDS.map(([b, notes, d]) => ({ b, kind: 'chord', root: n(notes[0]), tones: notes.slice(1).map(n), d })),
  ...OUTRO.map(([b, note]) => ({ b, kind: 'twinkle', m: n(note) })),
].sort((a, b) => a.b - b.b)

let timer = null
let loopStart = 0
let nextIdx = 0
let loopCount = 0

function playEvent(e, t) {
  if (e.kind === 'mel') {
    musicBox(e.m, t, { gain: 0.24 })
    // every other loop, add a sparkle an octave up
    if (loopCount % 2 === 1) musicBox(e.m + 12, t, { gain: 0.07, decay: 1.1, pan: 0.3 })
  } else if (e.kind === 'chord') {
    bass(e.root, t, e.d * BEAT)
    pad(e.tones, t, e.d * BEAT)
  } else {
    musicBox(e.m, t, { gain: 0.08, decay: 1.4, pan: (Math.random() - 0.5) * 0.8 })
  }
}

function schedule() {
  const horizon = ctx.currentTime + 0.3
  for (;;) {
    if (nextIdx >= EVENTS.length) {
      loopStart += LOOP_BEATS * BEAT
      nextIdx = 0
      loopCount++
    }
    const e = EVENTS[nextIdx]
    const t = loopStart + e.b * BEAT
    if (t > horizon) break
    if (t >= ctx.currentTime - 0.05) playEvent(e, t)
    nextIdx++
  }
}

function startMusic() {
  if (timer || !ensure()) return
  loopStart = ctx.currentTime + 0.3
  nextIdx = 0
  loopCount = 0
  schedule()
  timer = setInterval(schedule, 60)
}

function stopMusic() {
  clearInterval(timer)
  timer = null
}

/* ---------------- public API ---------------- */

function emit() {
  const running = !!ctx && ctx.state === 'running'
  listeners.forEach((fn) => fn({ muted, unlocked, running }))
}

function ready() {
  if (muted || !ensure()) return null
  if (ctx.state === 'suspended') ctx.resume()
  return ctx.currentTime + 0.01
}

const sound = {
  get muted() {
    return muted
  },
  get unlocked() {
    return unlocked
  },
  /** true once the browser is actually producing sound */
  get running() {
    return !!ctx && ctx.state === 'running'
  },

  subscribe(fn) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },

  /**
   * Try to start the music with no tap. Works only where the browser allows autoplay;
   * resolves true if the music is playing.
   */
  async tryAutoplay() {
    if (unlocked) return true
    if (muted || !ensure()) return false
    try {
      await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 400))])
    } catch {
      /* blocked */
    }
    if (ctx.state !== 'running') return false
    unlocked = true
    startMusic()
    emit()
    return true
  },

  /**
   * Call from a user gesture (click / tap / key). Safe to call repeatedly:
   * it keeps trying until the browser really lets audio run.
   */
  unlock() {
    if (muted || !ensure()) return
    if (ctx.state === 'running' && unlocked && keepAlive && !keepAlive.paused) return
    unlockMobile()
    if (!unlocked) {
      unlocked = true
      startMusic()
    }
    emit()
  },

  setMuted(value) {
    muted = value
    localStorage.setItem(STORAGE_KEY, value ? '1' : '0')
    if (ensure()) {
      const t = ctx.currentTime
      master.gain.cancelScheduledValues(t)
      master.gain.setTargetAtTime(value ? 0 : 0.9, t, 0.08)
      if (value) {
        setTimeout(stopMusic, 300)
        keepAlive?.pause()
      } else {
        unlockMobile()
        unlocked = true
        startMusic()
      }
    }
    emit()
  },

  toggle() {
    sound.setMuted(!muted)
  },

  /** Breath blowing out one candle. */
  blow() {
    const t = ready()
    if (t == null) return
    noise(t, 0.55, { from: 1600, to: 380, q: 0.7, gain: 0.55, attack: 0.07, pan: (Math.random() - 0.5) * 0.4 })
    noise(t + 0.02, 0.18, { type: 'highpass', from: 4000, to: 2500, q: 0.5, gain: 0.12, attack: 0.01 })
  },

  /** One big breath for every candle. */
  blowAll() {
    const t = ready()
    if (t == null) return
    noise(t, 1.0, { from: 1900, to: 300, q: 0.6, gain: 0.7, attack: 0.15 })
    noise(t + 0.05, 0.6, { type: 'highpass', from: 5000, to: 2200, q: 0.4, gain: 0.15, attack: 0.05 })
  },

  /** Party poppers + sparkle + "ta-da!" when the wish is made. */
  celebrate() {
    const t = ready()
    if (t == null) return
    const s = t + 0.35
    noise(s, 0.12, { type: 'highpass', from: 2500, to: 1200, q: 0.5, gain: 0.7, attack: 0.002, pan: -0.6 })
    thump(s, { pan: -0.6 })
    noise(s + 0.16, 0.12, { type: 'highpass', from: 2500, to: 1200, q: 0.5, gain: 0.7, attack: 0.002, pan: 0.6 })
    thump(s + 0.16, { pan: 0.6 })
    ;['C6', 'E6', 'G6', 'C7', 'E7', 'G7'].forEach((note, i) =>
      musicBox(n(note), s + 0.12 + i * 0.06, { gain: 0.12, decay: 1.2, dest: sfxBus, pan: i % 2 ? 0.4 : -0.4 }),
    )
    brass([n('C4'), n('E4'), n('G4'), n('C5')], s + 0.3, 0.14)
    brass([n('C4'), n('F4'), n('A4'), n('C5')], s + 0.46, 0.14)
    brass([n('C4'), n('E4'), n('G4'), n('C5'), n('E5')], s + 0.62, 1.3)
  },

  /** Extra confetti burst. */
  confetti() {
    const t = ready()
    if (t == null) return
    noise(t, 0.12, { type: 'highpass', from: 2500, to: 1200, q: 0.5, gain: 0.7, attack: 0.002, pan: -0.5 })
    thump(t, { pan: -0.5 })
    noise(t + 0.09, 0.12, { type: 'highpass', from: 2800, to: 1300, q: 0.5, gain: 0.6, attack: 0.002, pan: 0.5 })
    thump(t + 0.09, { from: 200, pan: 0.5 })
    ;['G6', 'C7', 'E7', 'G7'].forEach((note, i) =>
      musicBox(n(note), t + 0.1 + i * 0.05, { gain: 0.1, decay: 1, dest: sfxBus, pan: (Math.random() - 0.5) * 0.8 }),
    )
  },

  /** Match strike + flames catching. */
  relight() {
    const t = ready()
    if (t == null) return
    noise(t, 0.18, { type: 'highpass', from: 5000, to: 2500, q: 0.7, gain: 0.35, attack: 0.01 })
    noise(t + 0.12, 0.7, { type: 'lowpass', from: 400, to: 1400, q: 0.5, gain: 0.4, attack: 0.15 })
    musicBox(n('G5'), t + 0.35, { gain: 0.08, decay: 1, dest: sfxBus, pan: -0.3 })
    musicBox(n('C6'), t + 0.45, { gain: 0.08, decay: 1, dest: sfxBus, pan: 0.3 })
  },

  /** Soft UI tick. */
  click() {
    const t = ready()
    if (t == null) return
    musicBox(n('C6'), t, { gain: 0.06, decay: 0.3, dest: sfxBus })
  },
}

export default sound
