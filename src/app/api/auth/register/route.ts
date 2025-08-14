import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const registerSchema = z.object({
  email: z.string().email('有効なメールアドレスを入力してください'),
  password: z.string().min(8, 'パスワードは8文字以上で入力してください'),
  name: z.string().min(1, '名前を入力してください'),
})

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { email, password, name } = registerSchema.parse(body)

    const supabase = await createClient()

    // Supabase Authでユーザー登録
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name,
        },
      },
    })

    if (authError) {
      console.error('Authentication error:', authError)
      return NextResponse.json(
        { error: authError.message },
        { status: 400 }
      )
    }

    if (!authData.user) {
      return NextResponse.json(
        { error: 'ユーザー作成に失敗しました' },
        { status: 400 }
      )
    }

    // usersテーブルにプロフィール情報を保存
    const { error: profileError } = await supabase
      .from('users')
      .insert({
        id: authData.user.id,
        email,
        name,
        role: 'member',
      })

    if (profileError) {
      console.error('Profile creation error:', profileError)
      // 認証ユーザーは作成されたが、プロフィール作成に失敗
      // 通常はロールバック処理を行うが、Supabaseでは手動削除が必要
      return NextResponse.json(
        { error: 'プロフィール作成に失敗しました' },
        { status: 500 }
      )
    }

    // Slack通知設定のデフォルト値を作成
    await supabase
      .from('slack_notifications')
      .insert({
        user_id: authData.user.id,
        daily_reminder_time: '17:00',
        morning_briefing_time: '09:00',
        is_daily_reminder_enabled: true,
        is_morning_briefing_enabled: false,
      })

    return NextResponse.json({
      user: {
        id: authData.user.id,
        email,
        name,
      },
      session: authData.session,
    })
  } catch (error) {
    console.error('Registration error:', error)
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0]?.message || 'バリデーションエラー' },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}