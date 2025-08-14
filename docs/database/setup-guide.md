# Supabaseデータベースセットアップガイド

## 📋 概要

AI活用型日報管理システムのSupabaseデータベース設定手順と必要なSQLファイルの実行方法をまとめています。

## 🚀 セットアップ手順

### 1. Supabaseプロジェクト作成

1. [Supabase](https://supabase.com) にアクセス
2. 「Start your project」→「New project」をクリック
3. プロジェクト設定：
   - **Organization**: 個人アカウントまたは作成済みOrg
   - **Project name**: `ai-daily-report-system`
   - **Database Password**: 強力なパスワードを設定（メモしておく）
   - **Region**: `Northeast Asia (Tokyo)` を選択
4. 「Create new project」をクリック
5. プロジェクト作成完了まで約2分待機

### 2. 環境変数設定

プロジェクト作成後、以下の情報を取得：

1. Dashboard → Settings → API
2. 以下の値をコピー：
   - **Project URL**: `https://xxxxxxxxxxxxx.supabase.co`
   - **anon public**: `eyJhbGciOiJIUzI1NiIsI...`
   - **service_role**: `eyJhbGciOiJIUzI1NiIsI...`

3. プロジェクトルートに `.env.local` を作成：

```bash
# .env.local
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsI...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsI...

# OpenAI
OPENAI_API_KEY=sk-...

# Slack (後で設定)
SLACK_BOT_TOKEN=
SLACK_SIGNING_SECRET=
SLACK_CLIENT_ID=
SLACK_CLIENT_SECRET=

# App
NEXTAUTH_SECRET=your-secret-key
NEXTAUTH_URL=http://localhost:3000
```

### 3. SQLファイル実行

#### 3-1. データベーススキーマ作成

1. Supabase Dashboard → SQL Editor
2. `docs/database/schema.sql` の内容をコピー&ペースト
3. 「Run」をクリックして実行

#### 3-2. RLSポリシー設定

1. `docs/database/rls-policies.sql` の内容をコピー&ペースト
2. 「Run」をクリックして実行

#### 3-3. シードデータ投入（開発環境のみ）

1. `docs/database/seed-data.sql` の内容をコピー&ペースト
2. 「Run」をクリックして実行

### 4. 認証設定

#### 4-1. Email認証有効化

1. Dashboard → Authentication → Settings
2. **Email Auth** が有効になっていることを確認
3. **Confirm email** を有効化（推奨）

#### 4-2. Email Templates設定（オプション）

1. Authentication → Email Templates
2. 必要に応じて日本語メールテンプレートに変更

## 📁 SQLファイル構成

### `docs/database/schema.sql`
- 8つのテーブル定義
- インデックス作成
- updated_at自動更新トリガー
- データ制約とCHECK制約

### `docs/database/rls-policies.sql`
- Row Level Security有効化
- 全テーブルの詳細なポリシー設定
- ユーザー認証ベースのアクセス制御

### `docs/database/seed-data.sql`
- 開発・テスト用の初期データ
- サンプルユーザー、タスク、TODO、日報
- **注意**: 本番環境では使用しない

## 🔧 動作確認

### 1. テーブル作成確認

```sql
-- テーブル一覧確認
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;
```

### 2. RLS確認

```sql
-- RLS設定確認
SELECT schemaname, tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public';
```

### 3. シードデータ確認

```sql
-- ユーザー数確認
SELECT COUNT(*) FROM users;

-- タスク数確認
SELECT COUNT(*) FROM parent_tasks;
SELECT COUNT(*) FROM child_tasks;
SELECT COUNT(*) FROM todos;
```

## 🚨 トラブルシューティング

### エラー: `RLS is enabled but no policies exist`

**解決方法**: RLSポリシーが設定されていない
```sql
-- 該当テーブルのポリシー確認
SELECT * FROM pg_policies WHERE tablename = 'users';
```

### エラー: `permission denied for table`

**解決方法**: 認証状態または権限の問題
1. 正しいAPIキーを使用しているか確認
2. RLSポリシーが正しく設定されているか確認

### エラー: `duplicate key value violates unique constraint`

**解決方法**: 既存データとの重複
```sql
-- 既存データ削除（開発環境のみ）
TRUNCATE TABLE users, parent_tasks, child_tasks, todos CASCADE;
```

## 📊 データベース構造

```
users (ユーザー)
├── parent_tasks (親タスク/プロジェクト)
│   └── child_tasks (子タスク/工程)
│       └── todos (TODO/具体的作業)
│
├── daily_reports (日報)
│   ├── daily_report_todos (TODO実績)
│   └── urgent_tasks (突発タスク)
│
├── ai_conversations (AI対話履歴)
└── slack_notifications (Slack通知設定)
```

## 🔗 関連リンク

- [Supabase Documentation](https://supabase.com/docs)
- [Row Level Security](https://supabase.com/docs/guides/auth/row-level-security)
- [Supabase Auth](https://supabase.com/docs/guides/auth)

## 📝 次のステップ

1. ✅ Supabaseプロジェクト作成
2. ✅ 環境変数設定
3. ✅ SQLファイル実行
4. ⬜ 認証システム実装
5. ⬜ 基本UIコンポーネント作成
6. ⬜ タスク管理機能実装