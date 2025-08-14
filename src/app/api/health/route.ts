import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    console.log('Health check: Testing database connection...')
    
    const supabase = await createClient()
    
    // 簡単なクエリでデータベース接続を確認
    const startTime = Date.now()
    
    // まずはSupabase Auth接続確認
    const { data: authData, error: authError } = await supabase.auth.getSession()
    const authTime = Date.now() - startTime
    
    // データベーステーブル存在確認
    const dbStartTime = Date.now()
    const { data: tableCheck, error: tableError } = await supabase
      .from('users')
      .select('count')
      .limit(1)
    const dbTime = Date.now() - dbStartTime
    
    const status = {
      timestamp: new Date().toISOString(),
      supabase: {
        url: process.env.NEXT_PUBLIC_SUPABASE_URL?.substring(0, 30) + '...',
        auth: {
          connected: !authError,
          responseTime: authTime,
          error: authError?.message
        },
        database: {
          connected: !tableError,
          responseTime: dbTime,
          tablesExist: !tableError,
          error: tableError?.message,
          errorCode: tableError?.code
        }
      }
    }
    
    console.log('Health check results:', status)
    
    // 全て正常な場合は200、一部問題がある場合は206、全て失敗の場合は503
    const httpStatus = 
      !authError && !tableError ? 200 :
      (!authError || !tableError) ? 206 : 503
    
    return NextResponse.json(status, { status: httpStatus })
    
  } catch (error) {
    console.error('Health check error:', error)
    
    return NextResponse.json({
      timestamp: new Date().toISOString(),
      error: 'Health check failed',
      message: (error as Error).message,
      supabase: {
        url: process.env.NEXT_PUBLIC_SUPABASE_URL ? 'configured' : 'missing',
        connected: false
      }
    }, { status: 503 })
  }
}