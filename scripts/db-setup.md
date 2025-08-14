# データベースセットアップ実行ガイド

## 🎯 実行ステップ

実際にSupabaseでデータベースを設定するための手順です。

### 1. Supabaseプロジェクト作成

1. https://supabase.com にアクセス
2. 「New project」をクリック
3. 設定値:
   - **Name**: `ai-daily-report-system`
   - **Region**: `Northeast Asia (Tokyo)`  
   - **Password**: 強力なパスワードを生成・保存

### 2. 環境変数設定

プロジェクト作成後、以下を`.env.local`に設定:

```bash
# .env.local を作成してください
cp .env.local.example .env.local
```

Supabase Dashboard → Settings → API から以下をコピー:
- Project URL
- anon public key  
- service_role key

### 3. SQL実行

以下の順序でSupabase SQL Editorで実行:

#### ① スキーマ作成
```bash
# ファイル内容をコピーして SQL Editor で実行
cat docs/database/schema.sql
```

#### ② RLSポリシー設定  
```bash
# ファイル内容をコピーして SQL Editor で実行
cat docs/database/rls-policies.sql
```

#### ③ シードデータ投入（開発環境のみ）
```bash
# ファイル内容をコピーして SQL Editor で実行
cat docs/database/seed-data.sql
```

### 4. 接続テスト

```bash
# 接続テスト実行
npx tsx docs/database/connection-test.ts
```

### 5. 完了確認

✅ が全て表示されれば成功です！

---

## 📋 手動実行チェックリスト

**設定準備**:
- [ ] Supabaseプロジェクト作成
- [ ] `.env.local` 設定

**SQL実行**:  
- [ ] schema.sql 実行
- [ ] rls-policies.sql 実行
- [ ] seed-data.sql 実行（開発環境）

**確認**:
- [ ] 接続テスト成功
- [ ] docs/todo.md 更新

完了したら次のTODOに進めます！