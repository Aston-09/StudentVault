import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { previewMode, previewUser } from '../lib/preview'

const AuthContext = createContext({})

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(previewMode ? previewUser : null)
  const [loading, setLoading] = useState(!previewMode)

  useEffect(() => {
    if (previewMode) return
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
    })

    return () => subscription.unsubscribe()
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading }}>
      {!loading && children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
