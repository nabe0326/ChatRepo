import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    const supabase = await createClient()
    
    // サービスロールキーを使用して管理者権限でテーブル情報を取得
    const { createClient: createAdminClient } = require('@supabase/supabase-js')
    const adminSupabase = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
    
    console.log('Debug: Checking database tables...')
    
    // 各テーブルの存在確認と件数チェック
    const tables = [
      'users',
      'parent_tasks', 
      'child_tasks',
      'todos',
      'daily_reports',
      'urgent_tasks',
      'ai_conversations',
      'slack_notifications'
    ]
    
    const results = {}
    
    for (const table of tables) {
      try {
        const { data, error, count } = await adminSupabase
          .from(table)
          .select('*', { count: 'exact', head: true })
        
        results[table] = {
          exists: !error,
          count: count || 0,
          error: error?.message
        }
        
        if (!error) {
          console.log(`✅ ${table}: ${count} records`)
        } else {
          console.log(`❌ ${table}: ${error.message}`)
        }
      } catch (err) {
        results[table] = {
          exists: false,
          error: (err as Error).message
        }
        console.log(`❌ ${table}: ${(err as Error).message}`)
      }
    }
    
    // ユーザー作成テスト
    try {
      const { data: authUser } = await supabase.auth.getUser()
      console.log('Current auth user:', authUser.user?.id || 'none')
    } catch (err) {
      console.log('Auth user check failed:', (err as Error).message)
    }
    
    return NextResponse.json({
      timestamp: new Date().toISOString(),
      supabase_url: process.env.NEXT_PUBLIC_SUPABASE_URL?.substring(0, 30) + '...',
      has_service_key: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
      tables: results
    })
    
  } catch (error) {
    console.error('Debug tables error:', error)
    return NextResponse.json({
      error: 'Debug check failed',
      message: (error as Error).message
    }, { status: 500 })
  }
}