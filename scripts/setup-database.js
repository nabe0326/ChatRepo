#!/usr/bin/env node

/**
 * データベースセットアップスクリプト
 * Supabaseデータベースに必要なテーブルとポリシーを作成します
 */

const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')
const path = require('path')

// 環境変数チェック
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('❌ 必要な環境変数が設定されていません:')
  console.error('NEXT_PUBLIC_SUPABASE_URL:', SUPABASE_URL ? '✅' : '❌')
  console.error('SUPABASE_SERVICE_ROLE_KEY:', SUPABASE_SERVICE_KEY ? '✅' : '❌')
  process.exit(1)
}

// Supabaseクライアント（サービスロール）
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)

async function checkDatabaseConnection() {
  console.log('🔍 データベース接続を確認中...')
  
  try {
    const { data, error } = await supabase
      .from('users')
      .select('count')
      .limit(1)
    
    if (error) {
      if (error.code === '42P01') {
        console.log('ℹ️  usersテーブルが存在しません - セットアップが必要です')
        return false
      }
      throw error
    }
    
    console.log('✅ データベース接続OK - テーブルが存在します')
    return true
  } catch (error) {
    console.error('❌ データベース接続エラー:', error.message)
    return false
  }
}

async function executeSQLFile(filePath, description) {
  console.log(`📄 ${description}を実行中...`)
  
  try {
    const sql = fs.readFileSync(filePath, 'utf8')
    const { error } = await supabase.rpc('exec_sql', { sql })
    
    if (error) {
      // SQLを直接実行する場合の代替方法
      console.log('⚠️  rpc経由での実行に失敗 - 個別実行を試行中...')
      
      // SQLファイルを文単位で分割実行
      const statements = sql
        .split(';')
        .map(s => s.trim())
        .filter(s => s.length > 0 && !s.startsWith('--'))
      
      for (const statement of statements) {
        if (statement.trim()) {
          const { error: execError } = await supabase.rpc('exec', { 
            sql: statement + ';' 
          })
          if (execError) {
            console.warn(`⚠️  文の実行をスキップ: ${execError.message}`)
          }
        }
      }
    }
    
    console.log(`✅ ${description}完了`)
  } catch (error) {
    console.error(`❌ ${description}エラー:`, error.message)
    throw error
  }
}

async function setupDatabase() {
  console.log('🚀 データベースセットアップを開始します...')
  
  const dbPath = path.join(__dirname, '..', 'docs', 'database')
  
  try {
    // 1. スキーマ作成
    await executeSQLFile(
      path.join(dbPath, 'schema.sql'),
      'テーブル・インデックス・トリガー作成'
    )
    
    // 2. RLSポリシー設定
    await executeSQLFile(
      path.join(dbPath, 'rls-policies.sql'),
      'Row Level Security設定'
    )
    
    // 3. PostgreSQL関数作成
    await executeSQLFile(
      path.join(dbPath, 'ai-functions.sql'),
      'AI分析用PostgreSQL関数作成'
    )
    
    // 4. 初期データ投入（オプション）
    try {
      await executeSQLFile(
        path.join(dbPath, 'seed-data.sql'),
        'テストデータ投入'
      )
    } catch (error) {
      console.log('ℹ️  テストデータの投入をスキップしました')
    }
    
    console.log('🎉 データベースセットアップが完了しました！')
    
  } catch (error) {
    console.error('❌ セットアップ中にエラーが発生しました:', error.message)
    process.exit(1)
  }
}

async function main() {
  console.log('=' . repeat(50))
  console.log('AI活用型日報管理システム - データベースセットアップ')
  console.log('=' . repeat(50))
  
  const isConnected = await checkDatabaseConnection()
  
  if (!isConnected) {
    await setupDatabase()
  } else {
    console.log('✅ データベースは既にセットアップ済みです')
  }
  
  // セットアップ後の接続確認
  console.log('\n🔍 セットアップ後の確認...')
  const finalCheck = await checkDatabaseConnection()
  
  if (finalCheck) {
    console.log('🎉 セットアップ完了 - アプリケーションを起動できます！')
  } else {
    console.log('⚠️  手動でSupabaseコンソールからSQLを実行する必要があります')
    console.log('📖 詳細: docs/database/README.md を参照してください')
  }
}

if (require.main === module) {
  main().catch(console.error)
}