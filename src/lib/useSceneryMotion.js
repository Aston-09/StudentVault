import { useState } from 'react'

const preferenceKey = 'studentvault:scenery-paused'

export function useSceneryMotion() {
  const [paused, setPaused] = useState(() => {
    try {
      return window.localStorage.getItem(preferenceKey) === 'true'
    } catch {
      return false
    }
  })

  function toggle() {
    const next = !paused
    setPaused(next)
    try {
      window.localStorage.setItem(preferenceKey, String(next))
    } catch {
      // Motion can still be paused when browser storage is unavailable.
    }
  }

  return { paused, toggle }
}
