import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    const supabase = await createClient()
    
    console.log('Debug: Testing auth flow...')
    
    // 1. セッション取得テスト
    const sessionStart = Date.now()
    const { data: session, error: sessionError } = await supabase.auth.getSession()
    const sessionTime = Date.now() - sessionStart
    
    console.log('Session check:', { 
      hasSession: !!session.session, 
      userId: session.session?.user?.id,
      time: sessionTime,
      error: sessionError?.message 
    })
    
    // 2. 認証済みユーザーの場合、プロフィール取得テスト
    let profileResult = null
    if (session.session?.user) {
      const profileStart = Date.now()
      const { data: profile, error: profileError } = await supabase
        .from('users')
        .select('*')
        .eq('id', session.session.user.id)
        .single()
      const profileTime = Date.now() - profileStart
      
      profileResult = {
        found: !!profile,
        time: profileTime,
        error: profileError?.message,
        errorCode: profileError?.code,
        errorHint: profileError?.hint,
        userId: session.session.user.id
      }
      
      console.log('Profile check:', profileResult)
    }
    
    // 3. 直接usersテーブルクエリテスト（管理者権限）
    const { createClient: createAdminClient } = require('@supabase/supabase-js')
    const adminSupabase = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
    
    const { data: allUsers, error: usersError } = await adminSupabase
      .from('users')
      .select('id, email, name, role')
      .limit(5)
    
    return NextResponse.json({
      timestamp: new Date().toISOString(),
      session: {
        exists: !!session.session,
        userId: session.session?.user?.id,
        email: session.session?.user?.email,
        responseTime: sessionTime,
        error: sessionError?.message
      },
      profile: profileResult,
      adminQuery: {
        success: !usersError,
        userCount: allUsers?.length || 0,
        users: allUsers?.map(u => ({ id: u.id.substring(0, 8) + '...', email: u.email, name: u.name })),
        error: usersError?.message
      }
    })
    
  } catch (error) {
    console.error('Debug auth error:', error)
    return NextResponse.json({
      error: 'Debug auth failed',
      message: (error as Error).message
    }, { status: 500 })
  }
}