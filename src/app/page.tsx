'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/hooks/use-auth'

export default function HomePage() {
  const { user, loading, refresh } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [forceTimeout, setForceTimeout] = useState(false)

  // ページ固有のタイムアウト - 2秒後に強制的にログインページにリダイレクト
  useEffect(() => {
    const timeout = setTimeout(() => {
      console.warn('HomePage: Force timeout - redirecting to login')
      setForceTimeout(true)
      router.push('/login')
    }, 2000)

    return () => clearTimeout(timeout)
  }, [router])

  useEffect(() => {
    // タイムアウトした場合は処理をスキップ
    if (forceTimeout) return

    // 認証コードがある場合はコールバック処理
    const code = searchParams.get('code')
    if (code) {
      // URLからcodeパラメータを削除
      const url = new URL(window.location.href)
      url.searchParams.delete('code')
      window.history.replaceState({}, '', url.toString())
      
      // 認証状態を更新
      refresh()
      return
    }

    if (!loading) {
      if (!user) {
        // 未認証の場合はログインページにリダイレクト
        router.push('/login')
      } else {
        // 認証済みの場合はダッシュボードにリダイレクト
        router.push('/dashboard')
      }
    }
  }, [user, loading, router, searchParams, refresh, forceTimeout])

  if (loading && !forceTimeout) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900 mx-auto"></div>
          <p className="mt-2 text-gray-600">読み込み中...</p>
          <p className="mt-1 text-xs text-gray-400">2秒後に自動的にログインページに移動します</p>
        </div>
      </div>
    )
  }

  return null
}