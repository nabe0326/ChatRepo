'use client'

import React, { createContext, useContext, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { User } from '@/types'

interface AuthContextType {
  user: User | null
  loading: boolean
  signOut: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  // セーフティネット: 3秒後に強制的にローディングを終了
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (loading) {
        console.warn('Auth: Force stopping loading after 3 seconds - setting user to null')
        setLoading(false)
        setUser(null)
      }
    }, 3000)

    return () => clearTimeout(timeout)
  }, [loading])

  const getProfile = async (userId: string): Promise<User | null> => {
    try {
      console.log('Auth: Fetching profile for user:', userId)
      
      // タイムアウト付きでプロフィールを取得
      const profilePromise = supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single()
      
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Profile fetch timeout')), 8000)
      )
      
      const { data, error } = await Promise.race([
        profilePromise,
        timeoutPromise
      ]) as any

      if (error) {
        console.error('Profile fetch error:', error)
        console.error('Error details:', { code: error.code, message: error.message, hint: error.hint })
        
        // ユーザープロフィールが存在しない場合、Supabase Authのユーザー情報を使用
        if (error.code === 'PGRST116' || error.message === 'Profile fetch timeout' || error.message.includes('timeout')) {
          console.log('Auth: Profile not found or timeout, creating minimal user object from auth data')
          
          try {
            const authUserPromise = supabase.auth.getUser()
            const authTimeoutPromise = new Promise((_, reject) => 
              setTimeout(() => reject(new Error('Auth user timeout')), 5000)
            )
            
            const { data: authUser } = await Promise.race([
              authUserPromise,
              authTimeoutPromise
            ]) as any
            
            if (authUser.user && authUser.user.id === userId) {
              return {
                id: authUser.user.id,
                email: authUser.user.email || '',
                name: authUser.user.user_metadata?.name || 'Unknown User',
                role: 'member',
                created_at: authUser.user.created_at,
                updated_at: new Date().toISOString()
              }
            }
          } catch (authError) {
            console.error('Auth user fetch error:', authError)
          }
        }
        return null
      }

      console.log('Auth: Profile fetched successfully')
      return data
    } catch (error) {
      console.error('Profile fetch error:', error)
      return null
    }
  }

  const refresh = async () => {
    try {
      const { data: { user: authUser }, error } = await supabase.auth.getUser()
      
      if (error || !authUser) {
        setUser(null)
        return
      }

      const profile = await getProfile(authUser.id)
      setUser(profile)
    } catch (error) {
      console.error('Auth refresh error:', error)
      setUser(null)
    }
  }

  const signOut = async () => {
    try {
      await supabase.auth.signOut()
      setUser(null)
    } catch (error) {
      console.error('Sign out error:', error)
    }
  }

  useEffect(() => {
    let mounted = true

    // 初期ロード時の認証状態確認
    const initializeAuth = async () => {
      try {
        console.log('Auth: Initializing...')
        
        // タイムアウト付きでSupabaseセッションを取得
        const sessionPromise = supabase.auth.getSession()
        const timeoutPromise = new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Session timeout')), 8000)
        )
        
        const { data: { session }, error } = await Promise.race([
          sessionPromise,
          timeoutPromise
        ]) as any
        
        if (error) {
          console.error('Auth: Session error:', error)
          if (mounted) {
            setUser(null)
            setLoading(false)
          }
          return
        }
        
        // セッションが null の場合（未ログイン）は即座に完了
        if (!session) {
          console.log('Auth: No session - user not logged in, completing initialization')
          if (mounted) {
            setUser(null)
            setLoading(false)
          }
          return
        }
        
        // この段階では session.user が確実に存在する
        console.log('Auth: Session found, getting profile...')
        const profile = await getProfile(session.user.id)
        if (mounted) {
          setUser(profile)
        }
      } catch (error) {
        console.error('Auth initialization error:', error)
        if (mounted) {
          setUser(null)
        }
      } finally {
        if (mounted) {
          console.log('Auth: Initialization complete')
          setLoading(false)
        }
      }
    }

    initializeAuth()

    // 認証状態の変更を監視
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log('Auth: State change:', event, !!session)
      
      if (!mounted) return

      try {
        if (session?.user) {
          const profile = await getProfile(session.user.id)
          setUser(profile)
        } else {
          setUser(null)
        }
      } catch (error) {
        console.error('Auth state change error:', error)
        setUser(null)
      }
      
      setLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  return React.createElement(
    AuthContext.Provider,
    { value: { user, loading, signOut, refresh } },
    children
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}