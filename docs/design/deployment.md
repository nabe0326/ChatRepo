# MVP 運用・デプロイ設計

## 9.1 インフラ構成

### 本番環境構成
```
┌─────────────────────────────────────────────────────┐
│                    Cloudflare                       │
│                  (DDoS Protection)                  │
└──────────────────────┬──────────────────────────────┘
                       │
┌──────────────────────┴──────────────────────────────┐
│                    Vercel                           │
│              (Next.js Hosting)                      │
│   ┌────────────┐  ┌─────────────┐  ┌────────────┐ │
│   │  Web App   │  │  API Routes │  │   Static   │ │
│   │   (SSR)    │  │  (Serverless)│  │   Assets   │ │
│   └────────────┘  └─────────────┘  └────────────┘ │
└──────────────────────┬──────────────────────────────┘
                       │
         ┌─────────────┴─────────────┬─────────────────┐
         │                           │                 │
┌────────┴────────┐        ┌────────┴────────┐  ┌─────┴─────┐
│    Supabase     │        │   OpenAI API    │  │ Slack API │
│  ┌───────────┐  │        └─────────────────┘  └───────────┘
│  │PostgreSQL │  │
│  │   Auth    │  │
│  │  Storage  │  │
│  └───────────┘  │
└─────────────────┘
```

### 環境構成
- **開発環境**: ローカル開発
- **ステージング環境**: Vercel Preview Deployments
- **本番環境**: Vercel Production

## 9.2 デプロイフロー

### CI/CDパイプライン
```yaml
# .github/workflows/deploy.yml
name: Deploy

on:
  push:
    branches: [main]
  pull_request:
    types: [opened, synchronize]

jobs:
  preview:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Deploy to Vercel Preview
        uses: amondnet/vercel-action@v25
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
          vercel-args: '--prebuilt'
          
  production:
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Run tests
        run: |
          npm ci
          npm run test
          npm run build
      
      - name: Database Migration Check
        env:
          SUPABASE_DB_URL: ${{ secrets.SUPABASE_DB_URL }}
        run: |
          npx supabase db diff --schema public
          
      - name: Deploy to Vercel Production
        uses: amondnet/vercel-action@v25
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
          vercel-args: '--prod --prebuilt'
          
      - name: Run E2E tests on Production
        run: |
          npm run test:e2e:prod
          
      - name: Notify Slack
        uses: slackapi/slack-github-action@v1
        with:
          webhook: ${{ secrets.SLACK_WEBHOOK }}
          payload: |
            {
              "text": "本番環境へのデプロイが完了しました 🚀",
              "blocks": [{
                "type": "section",
                "text": {
                  "type": "mrkdwn",
                  "text": "*Deployment Complete*\n• Environment: Production\n• Version: ${{ github.sha }}\n• URL: https://yourdomain.com"
                }
              }]
            }
```

## 9.3 環境変数管理

### 環境変数設定
```bash
# .env.local (開発環境)
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=xxx

# サーバーサイド専用
SUPABASE_SERVICE_KEY=xxx
OPENAI_API_KEY=xxx
SLACK_BOT_TOKEN=xxx
SLACK_SIGNING_SECRET=xxx
ENCRYPTION_KEY=xxx
SENTRY_DSN=xxx

# .env.production (本番環境)
NEXT_PUBLIC_APP_URL=https://yourdomain.com
# 他の本番環境変数...
```

### Vercel環境変数設定
```typescript
// scripts/setup-vercel-env.ts
const envVars = [
  { key: 'NEXT_PUBLIC_APP_URL', value: process.env.PRODUCTION_URL, type: 'plain' },
  { key: 'SUPABASE_SERVICE_KEY', value: process.env.SUPABASE_SERVICE_KEY, type: 'encrypted' },
  { key: 'OPENAI_API_KEY', value: process.env.OPENAI_API_KEY, type: 'encrypted' },
  // ... 他の環境変数
];

// Vercel CLIで設定
for (const env of envVars) {
  await exec(`vercel env add ${env.key} production`);
}
```

## 9.4 データベース管理

### マイグレーション戦略
```bash
# supabase/migrations/001_initial_schema.sql
-- 初期スキーマ作成

# supabase/migrations/002_add_indexes.sql
-- インデックス追加

# マイグレーション実行
npx supabase db push
```

### バックアップ設定
```typescript
// scripts/backup-database.ts
import { createClient } from '@supabase/supabase-js';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

export async function backupDatabase() {
  const timestamp = new Date().toISOString();
  
  // Supabase からデータエクスポート
  const tables = ['users', 'parent_tasks', 'child_tasks', 'todos', 'daily_reports'];
  const backupData = {};
  
  for (const table of tables) {
    const { data } = await supabase.from(table).select('*');
    backupData[table] = data;
  }
  
  // S3 にバックアップ
  const s3Client = new S3Client({ region: 'ap-northeast-1' });
  await s3Client.send(new PutObjectCommand({
    Bucket: 'your-backup-bucket',
    Key: `backups/db-${timestamp}.json`,
    Body: JSON.stringify(backupData),
  }));
  
  console.log(`Backup completed: db-${timestamp}.json`);
}

// Cron設定 (GitHub Actions)
// 0 2 * * * (毎日午前2時)
```

## 9.5 監視・アラート

### Sentry設定
```typescript
// sentry.client.config.ts
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
  integrations: [
    new Sentry.BrowserTracing(),
    new Sentry.Replay({
      maskAllText: false,
      blockAllMedia: false,
    }),
  ],
  beforeSend(event, hint) {
    // 個人情報をマスク
    if (event.user) {
      event.user = {
        id: event.user.id,
        // emailは送信しない
      };
    }
    return event;
  },
});
```

### カスタムアラート
```typescript
// lib/monitoring/alerts.ts
export class AlertManager {
  async checkSystemHealth() {
    const checks = [
      this.checkDatabaseConnection(),
      this.checkAPILatency(),
      this.checkErrorRate(),
      this.checkDiskUsage(),
    ];
    
    const results = await Promise.all(checks);
    const failures = results.filter(r => !r.success);
    
    if (failures.length > 0) {
      await this.sendAlert({
        level: 'critical',
        message: 'System health check failed',
        details: failures,
      });
    }
  }
  
  private async checkAPILatency() {
    const start = Date.now();
    await fetch('/api/health');
    const latency = Date.now() - start;
    
    return {
      success: latency < 1000,
      metric: 'api_latency',
      value: latency,
    };
  }
  
  private async sendAlert(alert: Alert) {
    // Slack通知
    await slackClient.chat.postMessage({
      channel: '#alerts',
      text: `🚨 ${alert.level.toUpperCase()}: ${alert.message}`,
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*Alert Level:* ${alert.level}\n*Message:* ${alert.message}`,
          },
        },
      ],
    });
    
    // Sentryイベント
    Sentry.captureMessage(alert.message, alert.level);
  }
}
```

### ダッシュボード設定
```typescript
// monitoring/dashboard.ts
export const metricsConfig = {
  // Vercel Analytics
  webVitals: ['FCP', 'LCP', 'CLS', 'FID', 'TTFB'],
  
  // カスタムメトリクス
  custom: [
    {
      name: 'daily_active_users',
      query: 'SELECT COUNT(DISTINCT user_id) FROM daily_reports WHERE report_date = CURRENT_DATE',
    },
    {
      name: 'avg_completion_rate',
      query: 'SELECT AVG(completion_rate) FROM daily_reports WHERE report_date >= CURRENT_DATE - INTERVAL \'7 days\'',
    },
    {
      name: 'ai_usage_rate',
      query: 'SELECT COUNT(*) FROM ai_conversations WHERE created_at >= CURRENT_DATE',
    },
  ],
};
```

## 9.6 セキュリティ運用

### セキュリティチェックリスト
```markdown
## デプロイ前チェック
- [ ] 環境変数の確認（本番用設定）
- [ ] セキュリティヘッダーの設定
- [ ] SSL証明書の確認
- [ ] Rate Limiting の有効化
- [ ] WAF ルールの設定

## 定期チェック（月次）
- [ ] 依存関係の脆弱性スキャン
- [ ] アクセスログの監査
- [ ] 異常なAPIアクセスパターンの確認
- [ ] バックアップリストアテスト
- [ ] 権限設定の棚卸し
```

### セキュリティヘッダー
```typescript
// next.config.js
const securityHeaders = [
  {
    key: 'X-DNS-Prefetch-Control',
    value: 'on',
  },
  {
    key: 'X-XSS-Protection',
    value: '1; mode=block',
  },
  {
    key: 'X-Frame-Options',
    value: 'SAMEORIGIN',
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'Referrer-Policy',
    value: 'origin-when-cross-origin',
  },
  {
    key: 'Content-Security-Policy',
    value: ContentSecurityPolicy.replace(/\s{2,}/g, ' ').trim(),
  },
];
```

## 9.7 スケーリング対策

### パフォーマンスボトルネック対策
```typescript
// 1. データベースコネクションプーリング
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// 2. Redis キャッシュ（将来的な拡張）
import Redis from 'ioredis';
const redis = new Redis(process.env.REDIS_URL);

// 3. CDN設定
const cdnConfig = {
  images: {
    domains: ['images.microcms-assets.io', 'yourdomain.com'],
    loader: 'cloudinary',
  },
};
```

### 負荷分散戦略
```typescript
// Edge Functions活用
export const config = {
  runtime: 'edge',
  regions: ['iad1', 'hnd1'], // US East, Tokyo
};

// 重い処理のバックグラウンド化
import { Queue } from 'bull';
const reportQueue = new Queue('report-generation');

reportQueue.process(async (job) => {
  const { userId, date } = job.data;
  await generateHeavyReport(userId, date);
});
```

## 9.8 運用手順書

### デプロイ手順
1. コードレビュー完了確認
2. テスト実行（ローカル）
3. ステージング環境へデプロイ
4. ステージング環境でのE2Eテスト
5. 本番環境へデプロイ
6. 本番環境での動作確認
7. 監視ダッシュボード確認

### 障害対応フロー
1. アラート受信
2. 影響範囲の特定
3. 暫定対応（必要に応じてロールバック）
4. 原因調査
5. 恒久対応
6. 再発防止策の検討・実装

### 定期メンテナンス
- **日次**: バックアップ確認、エラーログ確認
- **週次**: パフォーマンスメトリクス分析
- **月次**: セキュリティアップデート、依存関係更新