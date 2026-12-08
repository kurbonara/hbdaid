import { useEffect, useState } from 'react'
import { Music, VolumeX } from 'lucide-react'
import sound from './sound.js'

export default function SoundToggle() {
  const [state, setState] = useState({ muted: sound.muted, unlocked: sound.unlocked })

  useEffect(() => sound.subscribe(setState), [])

  const playing = state.unlocked && !state.muted

  return (
    <button
      className={`sound-toggle ${playing ? 'playing' : ''}`}
      // keep the page-wide "first tap starts music" listener from also firing here
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        if (!sound.unlocked && !sound.muted) sound.unlock()
        else sound.toggle()
      }}
      aria-label={playing ? 'Mute music and sounds' : 'Turn on music and sounds'}
      title={playing ? 'Mute' : 'Sound on'}
    >
      {state.muted ? <VolumeX size={20} /> : <Music size={20} />}
      {playing && (
        <span className="eq" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
    </button>
  )
}
