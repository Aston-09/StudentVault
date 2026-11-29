import { Pause, Play } from 'lucide-react'

export default function Scenery({ scene = 'mixed', paused = false }) {
  const scenes = scene === 'mixed' ? ['books', 'laptop'] : [scene]

  return (
    <div className={`site-scenery ${scene === 'mixed' ? 'scenery-cycle' : ''}`} data-paused={paused} aria-hidden="true">
      {scenes.map(name => (
        <div key={name} className={`scenery-layer scenery-${name}`}>
          <img className="scenery-image" src={`/artwork/${name}-hd.webp`} width={name === 'library' ? 1672 : 2172} height={name === 'library' ? 941 : 724} alt="" decoding="async" />
        </div>
      ))}
    </div>
  )
}

export function SceneryToggle({ paused, onToggle }) {
  return (
    <button type="button" className="icon-button scenery-toggle" onClick={onToggle} aria-pressed={paused} aria-label="Pause background motion" title={paused ? 'Resume background motion' : 'Pause background motion'}>
      {paused ? <Play size={16} /> : <Pause size={16} />}
    </button>
  )
}
