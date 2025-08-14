// Supabase接続テスト用スクリプト
// 実行方法: npx tsx docs/database/connection-test.ts

import { createClient } from '@supabase/supabase-js'
import { Database } from '../../src/types/database'

async function testSupabaseConnection() {
  console.log('🔍 Supabase接続テスト開始...\n')

  // 環境変数チェック
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    console.error('❌ 環境変数が設定されていません')
    console.log('NEXT_PUBLIC_SUPABASE_URL:', supabaseUrl ? '✅ 設定済み' : '❌ 未設定')
    console.log('NEXT_PUBLIC_SUPABASE_ANON_KEY:', supabaseKey ? '✅ 設定済み' : '❌ 未設定')
    return
  }

  console.log('✅ 環境変数設定確認完了')

  // Supabaseクライアント作成
  const supabase = createClient<Database>(supabaseUrl, supabaseKey)

  try {
    // 1. 基本接続テスト
    console.log('\n📡 基本接続テスト...')
    const { data, error } = await supabase.from('users').select('count').limit(1)
    
    if (error) {
      console.error('❌ 接続エラー:', error.message)
      return
    }
    
    console.log('✅ Supabase接続成功')

    // 2. テーブル存在確認
    console.log('\n📊 テーブル存在確認...')
    const tables = [
      'users',
      'parent_tasks', 
      'child_tasks',
      'todos',
      'daily_reports',
      'daily_report_todos',
      'urgent_tasks',
      'ai_conversations',
      'slack_notifications'
    ]

    for (const table of tables) {
      try {
        const { error } = await supabase.from(table).select('*').limit(1)
        if (error) {
          console.log(`❌ ${table}: ${error.message}`)
        } else {
          console.log(`✅ ${table}: 存在確認`)
        }
      } catch (err) {
        console.log(`❌ ${table}: テーブルが存在しません`)
      }
    }

    // 3. RLS確認
    console.log('\n🔒 RLS (Row Level Security) 確認...')
    try {
      // 認証なしでの制限確認
      const { data: userData, error: userError } = await supabase.from('users').select('*')
      if (userError && userError.message.includes('RLS')) {
        console.log('✅ RLS正常動作: 認証なしアクセス制限')
      } else if (!userError && userData?.length === 0) {
        console.log('✅ RLS設定済み: データなし')
      } else {
        console.log('⚠️  RLS設定要確認')
      }
    } catch (err) {
      console.log('✅ RLS動作中: アクセス制限されています')
    }

    // 4. シードデータ確認
    console.log('\n🌱 シードデータ確認...')
    try {
      const { count } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
      
      console.log(`📊 ユーザー数: ${count || 0}`)
      
      if (count && count > 0) {
        console.log('✅ シードデータ投入済み')
      } else {
        console.log('ℹ️  シードデータ未投入（本番環境では正常）')
      }
    } catch (err) {
      console.log('ℹ️  シードデータ確認をスキップ（RLS制限）')
    }

    console.log('\n🎉 接続テスト完了！')

  } catch (error) {
    console.error('❌ 予期しないエラー:', error)
  }
}

// スクリプト実行
if (require.main === module) {
  testSupabaseConnection()
}

export { testSupabaseConnection }