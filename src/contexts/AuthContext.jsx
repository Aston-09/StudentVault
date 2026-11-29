import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { previewMode, previewUser } from '../lib/preview'
import { hasRecoveryUrlHint } from '../lib/passwordReset'

const AuthContext = createContext({})

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(previewMode ? previewUser : null)
  const [loading, setLoading] = useState(!previewMode)
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(() => !previewMode && hasRecoveryUrlHint())

  useEffect(() => {
    if (previewMode) return
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      if (!session?.user) {
        setIsPasswordRecovery(false)
      }
      setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null)
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true)
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const clearPasswordRecovery = () => setIsPasswordRecovery(false)

  return (
    <AuthContext.Provider value={{ user, loading, isPasswordRecovery, clearPasswordRecovery }}>
      {!loading && children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
