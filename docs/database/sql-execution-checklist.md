# SQL実行チェックリスト

## 📋 実行前チェック

### 1. Supabaseプロジェクト作成
- [ ] [Supabase](https://supabase.com) でプロジェクト作成完了
- [ ] プロジェクト名: `ai-daily-report-system`
- [ ] リージョン: `Northeast Asia (Tokyo)`
- [ ] データベースパスワード設定完了

### 2. 環境変数設定
- [ ] `.env.local` ファイル作成
- [ ] `NEXT_PUBLIC_SUPABASE_URL` 設定
- [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY` 設定
- [ ] `SUPABASE_SERVICE_ROLE_KEY` 設定

## 🚀 SQL実行手順

### ステップ1: スキーマ作成

**実行ファイル**: `docs/database/schema.sql`

1. Supabase Dashboard → SQL Editor
2. 新しいクエリを作成
3. `schema.sql` の全内容をコピー&ペースト
4. 「Run」をクリック

**期待される結果**:
```
Success. No rows returned
CREATE TABLE
CREATE TABLE
...
CREATE INDEX
CREATE TRIGGER
```

**確認項目**:
- [ ] 9個のテーブル作成成功
- [ ] 7個のインデックス作成成功  
- [ ] 6個のトリガー作成成功
- [ ] エラーなし

### ステップ2: RLSポリシー設定

**実行ファイル**: `docs/database/rls-policies.sql`

1. 新しいクエリを作成
2. `rls-policies.sql` の全内容をコピー&ペースト
3. 「Run」をクリック

**期待される結果**:
```
Success. No rows returned
ALTER TABLE
CREATE POLICY
...
```

**確認項目**:
- [ ] 9個のテーブルでRLS有効化
- [ ] 36個のポリシー作成成功
- [ ] エラーなし

### ステップ3: シードデータ投入（開発環境のみ）

**実行ファイル**: `docs/database/seed-data.sql`

1. 新しいクエリを作成
2. `seed-data.sql` の全内容をコピー&ペースト
3. 「Run」をクリック

**期待される結果**:
```
Success. No rows returned
INSERT 0 3
INSERT 0 3
...
```

**確認項目**:
- [ ] ユーザーデータ投入成功（3件）
- [ ] 親タスクデータ投入成功（3件）
- [ ] 子タスクデータ投入成功（7件）
- [ ] TODOデータ投入成功（7件）
- [ ] その他テーブルデータ投入成功
- [ ] エラーなし

## ✅ 実行後確認

### 1. テーブル確認

```sql
-- テーブル一覧
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;
```

**期待結果**: 9個のテーブル表示

### 2. データ確認

```sql
-- データ件数確認
SELECT 
  'users' as table_name, COUNT(*) as count FROM users
UNION ALL
SELECT 
  'parent_tasks', COUNT(*) FROM parent_tasks
UNION ALL
SELECT 
  'child_tasks', COUNT(*) FROM child_tasks
UNION ALL
SELECT 
  'todos', COUNT(*) FROM todos;
```

**期待結果**（シードデータ投入時）:
- users: 3件
- parent_tasks: 3件  
- child_tasks: 7件
- todos: 7件

### 3. RLS確認

```sql
-- RLS設定確認
SELECT schemaname, tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public'
ORDER BY tablename;
```

**期待結果**: 全テーブルで `rowsecurity = true`

### 4. 接続テスト実行

```bash
# プロジェクトルートで実行
npx tsx docs/database/connection-test.ts
```

**期待結果**: 全ての✅チェックが表示される

## 🚨 エラー対応

### よくあるエラーと対処法

#### `relation "xxx" does not exist`
**原因**: テーブルが作成されていない
**対処**: schema.sqlを再実行

#### `RLS is enabled but no policies exist`
**原因**: RLSポリシーが設定されていない
**対処**: rls-policies.sqlを再実行

#### `duplicate key value violates unique constraint`
**原因**: シードデータの重複実行
**対処**: データクリア後に再実行
```sql
TRUNCATE TABLE users, parent_tasks, child_tasks, todos, 
  daily_reports, daily_report_todos, urgent_tasks, 
  ai_conversations, slack_notifications CASCADE;
```

#### `permission denied for table`
**原因**: 権限不足またはRLS制限
**対処**: 
1. 正しいAPIキー確認
2. RLSポリシー確認

## 📝 完了確認

実行完了後、以下をチェック:

- [ ] ✅ スキーマ作成完了
- [ ] ✅ RLSポリシー設定完了  
- [ ] ✅ シードデータ投入完了（開発環境）
- [ ] ✅ 接続テスト成功
- [ ] ✅ エラーなし
- [ ] ✅ docs/todo.md の該当項目を`[x]`に更新

## 🎯 次のステップ

データベース設定完了後:

1. 認証システム実装
2. 基本UIコンポーネント作成
3. タスク管理機能実装
4. API Routes実装