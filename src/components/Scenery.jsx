export default function Scenery({ scene = 'mixed' }) {
  const image = scene === 'mixed' ? 'books' : scene

  return (
    <div className="site-scenery" aria-hidden="true">
      <div className="scenery-layer">
        <img className="scenery-image" src={`/artwork/${image}-hd.webp`} width={image === 'library' ? 1672 : 2172} height={image === 'library' ? 941 : 724} alt="" decoding="async" />
      </div>
    </div>
  )
}
