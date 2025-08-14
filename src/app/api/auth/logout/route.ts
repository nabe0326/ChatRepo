import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(_request: NextRequest) {
  try {
    const supabase = await createClient()

    // Supabase Authからログアウト
    const { error } = await supabase.auth.signOut()

    if (error) {
      console.error('Logout error:', error)
      return NextResponse.json(
        { error: 'ログアウトに失敗しました' },
        { status: 400 }
      )
    }

    return NextResponse.json({ message: 'ログアウトしました' })
  } catch (error) {
    console.error('Logout error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}