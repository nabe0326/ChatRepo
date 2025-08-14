# 1. システムアーキテクチャ
## 1.1 技術スタック
Frontend:
├── Next.js 14 (App Router)
├── React 18
├── TypeScript 5
├── Tailwind CSS 3
├── shadcn/ui
├── React Hook Form
├── Zod (バリデーション)
└── SWR (データフェッチング)

Backend:
├── Next.js API Routes
├── Supabase
│   ├── PostgreSQL
│   ├── Auth
│   ├── Realtime
│   └── Storage
├── OpenAI API (GPT-4)
└── Slack API

DevOps:
├── Vercel (ホスティング)
├── GitHub Actions (CI/CD)
└── Sentry (エラー監視)

## 1.2 ディレクトリ構造
# MVP向け調整済みシステムアーキテクチャ

## 1. 技術スタック（MVP版）

```
Frontend:
├── Next.js 14 (App Router)
├── React 18
├── TypeScript 5
├── Tailwind CSS 3
├── shadcn/ui
├── React Hook Form
├── Zod (バリデーション)
└── SWR (データフェッチング)

Backend:
├── Next.js API Routes
├── Supabase
│   ├── PostgreSQL
│   ├── Auth
│   ├── Realtime
│   └── Storage
├── OpenAI API (GPT-4)
└── Slack API (Webhook のみ ← MVPでは簡略化)

DevOps (MVP後半で追加):
├── Vercel (ホスティング)
├── GitHub Actions (基本的なCI)
└── Sentry (Phase 3で追加)
```

## 2. MVPディレクトリ構造

```
src/
├── app/                         # Next.js App Router
│   ├── (auth)/                 # 認証が必要ないページ
│   │   ├── login/
│   │   │   └── page.tsx
│   │   └── register/
│   │       └── page.tsx
│   ├── (dashboard)/            # 認証が必要なページ
│   │   ├── layout.tsx          # 共通レイアウト（ヘッダー、サイドバー）
│   │   ├── page.tsx            # ダッシュボード
│   │   ├── tasks/              # タスク管理
│   │   │   ├── page.tsx        # タスク一覧
│   │   │   └── [id]/
│   │   │       └── page.tsx    # タスク詳細
│   │   ├── reports/            # 日報
│   │   │   ├── page.tsx        # 日報一覧
│   │   │   ├── new/
│   │   │   │   └── page.tsx    # 日報作成
│   │   │   └── [date]/
│   │   │       └── page.tsx    # 日報詳細
│   │   └── tomorrow/           # 明日準備
│   │       └── page.tsx
│   ├── api/                    # API Routes
│   │   ├── auth/               # 認証関連
│   │   ├── tasks/              # タスク管理
│   │   │   ├── parent/
│   │   │   ├── child/
│   │   │   └── todos/
│   │   ├── reports/            # 日報
│   │   ├── ai/                 # AI関連
│   │   │   ├── chat/
│   │   │   └── analyze/
│   │   └── slack/              # Slack通知
│   ├── layout.tsx              # ルートレイアウト
│   ├── page.tsx                # ランディングページ
│   └── globals.css             # グローバルCSS
│
├── components/                  # UIコンポーネント
│   ├── ui/                     # shadcn/ui 基本コンポーネント
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── dialog.tsx
│   │   └── ...
│   ├── features/               # 機能別コンポーネント
│   │   ├── tasks/              # タスク関連
│   │   │   ├── TaskTree.tsx
│   │   │   ├── TodoList.tsx
│   │   │   └── TodoItem.tsx
│   │   ├── reports/            # 日報関連
│   │   │   ├── ReportForm.tsx
│   │   │   ├── AIChatInterface.tsx
│   │   │   └── ReportSummary.tsx
│   │   └── tomorrow/           # 明日準備関連
│   │       └── TomorrowPlanner.tsx
│   └── layouts/                # レイアウトコンポーネント
│       ├── Header.tsx
│       ├── Sidebar.tsx
│       └── Footer.tsx
│
├── lib/                        # ユーティリティ・ライブラリ
│   ├── supabase/              # Supabaseクライアント
│   │   ├── client.ts          # ブラウザ用クライアント
│   │   ├── server.ts          # サーバー用クライアント
│   │   └── auth.ts            # 認証ヘルパー
│   ├── openai/                # OpenAI統合
│   │   ├── client.ts
│   │   └── prompts.ts         # プロンプトテンプレート
│   ├── slack/                 # Slack統合（MVPではシンプルに）
│   │   └── webhook.ts
│   ├── validations/           # Zodスキーマ
│   │   ├── task.ts
│   │   ├── report.ts
│   │   └── user.ts
│   └── utils.ts               # 汎用ユーティリティ
│
├── hooks/                     # カスタムフック
│   ├── useTasks.ts
│   ├── useReports.ts
│   └── useAuth.ts
│
├── types/                     # TypeScript型定義
│   ├── database.ts            # Supabase型
│   ├── api.ts                 # APIレスポンス型
│   └── index.ts               # 共通型
│
└── stores/                    # 状態管理（必要に応じて）
    └── todoStore.ts           # Zustand store

```

## 3. MVPでの簡略化ポイント

### 初期フェーズで省略
- **Sentry**: エラー監視は後回し（console.errorで対応）
- **GitHub Actions**: 複雑なCI/CDは後回し（Vercelの自動デプロイで対応）
- **Slack App**: OAuth認証は省略、Webhook通知のみ
- **キャッシュ層**: Redis等は使わず、Next.jsのキャッシュ機能で対応
- **キューシステム**: バックグラウンドジョブは同期処理で対応

### 段階的に追加
1. **Phase 1**: 基本機能のみ
2. **Phase 2**: Slack Webhook、基本的なCI
3. **Phase 3**: Sentry、高度なSlack統合、パフォーマンス最適化

## 4. 開発の優先順位

### 最優先（Week 1-2）
1. Supabase Auth による認証
2. データベーススキーマ実装
3. 基本的なCRUD API

### 高優先（Week 3-4）
1. 3階層タスク管理UI
2. TODO基盤の日報作成
3. 基本的なダッシュボード

### 中優先（Week 5-6）
1. AI対話型入力
2. 明日準備機能
3. Slack通知（Webhook）

### 低優先（MVP後）
1. 高度なエラー処理
2. パフォーマンス最適化
3. E2Eテスト
4. CI/CD整備

## 5. 技術的な注意点

### Supabase設定
```typescript
// MVPでは以下の機能を活用
- Row Level Security (RLS) // セキュリティ
- Realtime subscriptions  // リアルタイム更新（TODO更新時）
- Auth hooks             // 認証フック
```

### API設計
```typescript
// シンプルなRESTful設計
- GET /api/tasks/parent     // 一覧取得
- POST /api/tasks/parent    // 作成
- PATCH /api/tasks/parent/[id] // 更新
- DELETE /api/tasks/parent/[id] // 削除
```

### エラーハンドリング
```typescript
// MVPではシンプルに
try {
  // 処理
} catch (error) {
  console.error(error);
  return NextResponse.json(
    { error: 'エラーが発生しました' },
    { status: 500 }
  );
}
```
