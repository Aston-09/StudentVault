import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { previewMode, previewUser } from '../lib/preview'
import { hasRecoveryUrlHint } from '../lib/passwordReset'

const AuthContext = createContext({})

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(previewMode ? previewUser : null)
  const [loading, setLoading] = useState(!previewMode)
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(() => !previewMode && hasRecoveryUrlHint())
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)

  useEffect(() => {
    if (previewMode) return

    async function checkAdmin(currentUser) {
      if (!currentUser) {
        setIsPlatformAdmin(false)
        return
      }
      try {
        const { data, error } = await supabase.rpc('am_i_platform_admin')
        setIsPlatformAdmin(!error && data === true)
      } catch {
        setIsPlatformAdmin(false)
      }
    }

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      const currentUser = session?.user ?? null
      setUser(currentUser)
      if (!currentUser) {
        setIsPasswordRecovery(false)
      }
      await checkAdmin(currentUser)
      setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const currentUser = session?.user ?? null
      setUser(currentUser)
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true)
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false)
        setIsPlatformAdmin(false)
      } else if (event === 'SIGNED_IN') {
        checkAdmin(currentUser)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const clearPasswordRecovery = () => setIsPasswordRecovery(false)

  return (
    <AuthContext.Provider value={{ user, loading, isPasswordRecovery, clearPasswordRecovery, isPlatformAdmin }}>
      {!loading && children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
