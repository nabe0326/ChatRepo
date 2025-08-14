# CLAUDE.md

このファイルは、Claude Code がこのリポジトリで作業する際のガイドラインを提供します。

## プロジェクト概要

AI活用型日報管理システム - TODOベースの効率的な日報作成とAI対話型入力を実現するWebアプリケーションです。

### システムの目的
- 日報作成時間を70%削減
- TODO基盤の計画的なタスク管理
- AI対話による自然な日報入力
- マネージャーの管理負荷軽減

### 主要機能
1. **3階層タスク管理**: 親タスク > 子タスク > TODO
2. **TODO基盤の日報**: 予定TODOの実績入力で日報作成
3. **AI対話型入力**: 自然言語での作業内容入力とAI対話
4. **明日準備機能**: AI駆動の翌日TODO提案
5. **Slack連携**: リマインダーと通知

## 技術スタック

**フレームワーク:**
- Next.js 14 (App Router)
- React 19 + TypeScript
- Tailwind CSS v4
- Turbopack (開発環境)

**バックエンド・データベース:**
- Supabase (PostgreSQL + Auth + Realtime)
- Next.js API Routes
- OpenAI GPT-4 API
- Slack Webhook API

**開発ツール:**
- ESLint (Next.js TypeScript設定)
- PostCSS (Tailwind CSS v4用)
- Geistフォント (sans/mono)

## 主要コマンド

**開発:**
- `npm run dev` - 開発サーバー起動 (Turbopack使用)
- `npm run build` - プロダクションビルド
- `npm start` - プロダクションサーバー起動
- `npm run lint` - ESLintによるコードチェック

**データベース (今後追加予定):**
- `npx supabase start` - ローカルSupabase起動
- `npx supabase db push` - マイグレーション実行
- `npx supabase db reset` - データベースリセット

## プロジェクト構造

```
src/
├── app/                    # Next.js App Router
│   ├── (auth)/            # 認証関連ページ
│   │   ├── login/         # ログイン
│   │   └── register/      # ユーザー登録
│   ├── (dashboard)/       # メインアプリケーション
│   │   ├── tasks/         # タスク管理
│   │   ├── reports/       # 日報管理
│   │   └── tomorrow/      # 明日準備
│   ├── api/               # API Routes
│   │   ├── auth/          # 認証API
│   │   ├── tasks/         # タスク管理API
│   │   ├── reports/       # 日報API
│   │   ├── ai/            # AI関連API
│   │   └── slack/         # Slack連携API
│   ├── layout.tsx         # ルートレイアウト
│   ├── page.tsx           # ホームページ
│   └── globals.css        # グローバルスタイル
├── components/            # UIコンポーネント
│   ├── ui/               # 基本UIコンポーネント
│   ├── features/         # 機能別コンポーネント
│   └── layouts/          # レイアウトコンポーネント
├── lib/                  # ユーティリティ
│   ├── supabase/        # Supabaseクライアント
│   ├── openai/          # OpenAI統合
│   └── slack/           # Slack統合
├── hooks/               # カスタムフック
└── types/               # TypeScript型定義
```

## 開発ガイドライン

### コーディング規約
- **TypeScript**: 厳格モード有効 (`strict: true`)
- **命名規則**: 
  - 変数・関数: camelCase
  - コンポーネント・型: PascalCase
  - 定数: UPPER_SNAKE_CASE
- **インポート**: パスエイリアス `@/*` を使用 (`./src/*` にマップ)

### アーキテクチャ原則
- **Server Components優先**: 可能な限りサーバーコンポーネントを使用
- **Client Components**: インタラクティブな部分のみ
- **データ取得**: Server Componentsでfetch、Client ComponentsでSWR
- **状態管理**: 必要に応じてZustand使用
- **セキュリティ**: Supabase RLSで行レベルセキュリティ確保

### スタイリング
- **Tailwind CSS v4**: `@theme inline` 設定使用
- **カスタムCSS変数**: テーマ設定 (`--background`, `--foreground`)
- **ダークモード**: `prefers-color-scheme` で対応
- **レスポンシブ**: モバイルファースト設計

### API設計
- **RESTful設計**: 標準的なHTTPメソッド使用
- **エラーハンドリング**: 統一されたエラーレスポンス形式
- **バリデーション**: Zodによる入力検証
- **認証**: Supabase Authによる保護

## MVP開発の優先順位

### Phase 1: 基盤構築（Week 1-2）
1. Supabase設定とデータベーススキーマ
2. 認証システム（ログイン・登録）
3. 基本的なレイアウトとナビゲーション

### Phase 2: コア機能（Week 3-6）
1. 3階層タスク管理CRUD
2. TODO管理機能
3. 基本的な日報作成機能

### Phase 3: AI機能（Week 7-9）
1. OpenAI API統合
2. AI対話型日報作成
3. 明日準備機能（AI TODO提案）

### Phase 4: 連携機能（Week 10-12）
1. Slack Webhook通知
2. ダッシュボード表示
3. テストとバグ修正

## 重要な参考資料

- **要件定義書**: @docs/requirements.md
- **データベース設計**: @docs/design/database.md
- **API設計**: @docs/design/api.md
- **画面設計**: @docs/design/screens.md
- **TODOリスト**: @docs/todo.md
- **開発計画**: @prompt_plan.md

## 注意事項

- 環境変数は `.env.local` で管理
- APIキーは絶対にコミットしない
- エラーは適切にログ出力し、ユーザーには分かりやすいメッセージを表示
- 定期的にコミットし、意味のあるコミットメッセージを記載（日本語可）
- MVPではシンプルさを優先し、過度な最適化は避ける

## TODO管理ルール

### TODOリスト更新の指示
- **必須**: 作業開始前に @docs/todo.md の該当タスクを確認
- **必須**: タスク完了時は `- [ ]` を `- [x]` に変更
- **必須**: 新しいタスクを発見した場合は適切なセクションに追加
- **推奨**: 毎日の作業終了時に進捗を更新
- **推奨**: 週次で優先度を見直し、「今週のタスク」セクションを更新

### 作業フロー
1. @docs/todo.md でタスクの詳細を確認
2. 作業開始時にタスクの状況をチェック
3. 実装・テスト・ドキュメント更新
4. 完了時にTODOリストを更新（`[x]`マーク）
5. 関連する新タスクがあれば追加

### 進捗レポート
- 重要な完了タスクは「完了した作業」セクションに日付付きで記録
- ブロッカーや課題は「注意事項」に追記
- 設計変更や技術的決定は適切なドキュメントに反映

## 今後の追加予定

- テスト環境（Jest + React Testing Library）
- E2Eテスト（Playwright）
- CI/CD（GitHub Actions）
- エラー監視（Sentry）
- パフォーマンス最適化