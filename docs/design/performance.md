# MVP パフォーマンス最適化設計

## 7.1 データベース最適化

### クエリ最適化
```typescript
// lib/db/queries.ts

// ❌ N+1問題のあるクエリ
const todos = await supabase.from('todos').select('*');
for (const todo of todos.data) {
  const childTask = await supabase
    .from('child_tasks')
    .select('*')
    .eq('id', todo.child_task_id)
    .single();
}

// ✅ JOINを使った最適化されたクエリ
const todosWithTasks = await supabase
  .from('todos')
  .select(`
    *,
    child_task:child_tasks (
      id,
      title,
      parent_task:parent_tasks (
        id,
        title
      )
    )
  `)
  .eq('user_id', userId)
  .eq('scheduled_date', date);
```

### ビューの活用
```sql
-- 日報サマリービュー
CREATE VIEW daily_report_summary AS
SELECT 
  dr.id,
  dr.user_id,
  dr.report_date,
  dr.mood_score,
  dr.completion_rate,
  COUNT(DISTINCT drt.todo_id) as completed_todos,
  COUNT(DISTINCT ut.id) as urgent_tasks,
  SUM(drt.actual_minutes) as total_actual_minutes
FROM daily_reports dr
LEFT JOIN daily_report_todos drt ON dr.id = drt.daily_report_id
LEFT JOIN urgent_tasks ut ON dr.id = ut.daily_report_id
GROUP BY dr.id;

-- インデックス付きマテリアライズドビュー（高負荷クエリ用）
CREATE MATERIALIZED VIEW user_task_stats AS
SELECT 
  u.id as user_id,
  COUNT(DISTINCT pt.id) as total_projects,
  COUNT(DISTINCT ct.id) as total_tasks,
  AVG(t.completion_rate) as avg_completion_rate
FROM users u
LEFT JOIN parent_tasks pt ON u.id = pt.user_id
LEFT JOIN child_tasks ct ON pt.id = ct.parent_task_id
LEFT JOIN todos t ON ct.id = t.child_task_id
GROUP BY u.id;

CREATE INDEX idx_user_task_stats_user_id ON user_task_stats(user_id);
```

## 7.2 フロントエンド最適化

### React Server Components活用
```typescript
// app/(dashboard)/page.tsx
// Server Component（データフェッチ）
export default async function DashboardPage() {
  const session = await getSession();
  const todos = await getTodosForUser(session.user.id);
  
  return (
    <div>
      <DashboardHeader user={session.user} />
      <Suspense fallback={<TodoListSkeleton />}>
        <TodoListClient initialTodos={todos} />
      </Suspense>
    </div>
  );
}

// components/features/todo/TodoListClient.tsx
// Client Component（インタラクティブ）
'use client';

export function TodoListClient({ initialTodos }: { initialTodos: Todo[] }) {
  const [todos, setTodos] = useState(initialTodos);
  
  // SWRで最新データを取得
  const { data } = useSWR('/api/todos', fetcher, {
    fallbackData: initialTodos,
    refreshInterval: 30000, // 30秒ごとに更新
  });
  
  useEffect(() => {
    if (data) setTodos(data);
  }, [data]);
  
  return <TodoList todos={todos} />;
}
```

### 画像最適化
```typescript
// components/ui/Avatar.tsx
import Image from 'next/image';

export function Avatar({ user }: { user: User }) {
  return (
    <Image
      src={user.avatar_url || '/default-avatar.png'}
      alt={user.name}
      width={40}
      height={40}
      className="rounded-full"
      placeholder="blur"
      blurDataURL="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ..."
    />
  );
}
```

### コード分割とLazy Loading
```typescript
// app/(dashboard)/reports/new/page.tsx
import dynamic from 'next/dynamic';

// AI対話インターフェースは初期表示に不要なので遅延読み込み
const AIChatInterface = dynamic(
  () => import('@/components/features/report/AIChatInterface'),
  {
    loading: () => <div>AI機能を読み込み中...</div>,
    ssr: false,
  }
);

export default function NewReportPage() {
  const [mode, setMode] = useState<'form' | 'ai'>('form');
  
  return (
    <div>
      <TabSwitcher value={mode} onChange={setMode} />
      {mode === 'form' ? (
        <ReportForm />
      ) : (
        <AIChatInterface />
      )}
    </div>
  );
}
```

## 7.3 API最適化

### キャッシュ戦略
```typescript
// app/api/todos/route.ts
import { revalidateTag } from 'next/cache';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date');
  
  // Next.js Data Cacheを活用
  const todos = await fetch(`${process.env.SUPABASE_URL}/rest/v1/todos`, {
    headers: {
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
    },
    next: {
      revalidate: 300, // 5分間キャッシュ
      tags: [`todos-${userId}-${date}`],
    },
  });
  
  return Response.json(await todos.json());
}

export async function POST(request: Request) {
  // TODO作成処理
  
  // 関連するキャッシュを無効化
  revalidateTag(`todos-${userId}-${date}`);
  
  return Response.json({ success: true });
}
```

### バッチ処理
```typescript
// lib/batch/reportGenerator.ts
export async function generateBatchReports(userIds: string[]) {
  // 個別処理ではなくバッチで取得
  const allTodos = await supabase
    .from('todos')
    .select('*')
    .in('user_id', userIds)
    .eq('scheduled_date', today);
  
  // ユーザーごとにグループ化
  const todosByUser = groupBy(allTodos.data, 'user_id');
  
  // 並列処理
  const reports = await Promise.all(
    userIds.map(userId => 
      generateUserReport(userId, todosByUser[userId] || [])
    )
  );
  
  // バルクインサート
  await supabase.from('daily_reports').insert(reports);
}
```

## 7.4 AI API最適化

### ストリーミングレスポンス
```typescript
// app/api/ai/chat/route.ts
import { OpenAIStream, StreamingTextResponse } from 'ai';

export async function POST(request: Request) {
  const { message, context } = await request.json();
  
  const response = await openai.chat.completions.create({
    model: 'gpt-4-turbo-preview',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: message },
    ],
    temperature: 0.7,
    stream: true,
  });
  
  const stream = OpenAIStream(response, {
    onCompletion: async (completion) => {
      // 会話履歴を保存
      await saveConversation(userId, message, completion);
    },
  });
  
  return new StreamingTextResponse(stream);
}
```

### プロンプトキャッシュ
```typescript
// lib/ai/promptCache.ts
import { LRUCache } from 'lru-cache';

const promptCache = new LRUCache<string, string>({
  max: 100,
  ttl: 1000 * 60 * 60, // 1時間
});

export async function getCachedCompletion(
  prompt: string,
  context: any
): Promise<string | null> {
  const cacheKey = generateCacheKey(prompt, context);
  return promptCache.get(cacheKey);
}

export function setCachedCompletion(
  prompt: string,
  context: any,
  completion: string
) {
  const cacheKey = generateCacheKey(prompt, context);
  promptCache.set(cacheKey, completion);
}
```

## 7.5 バンドルサイズ最適化

### 動的インポート
```typescript
// lib/utils/export.ts
export async function exportToPDF(report: DailyReport) {
  // PDFライブラリは必要時のみ読み込み
  const { jsPDF } = await import('jspdf');
  
  const doc = new jsPDF();
  // PDF生成処理
  return doc;
}
```

### Tree Shaking設定
```javascript
// next.config.js
module.exports = {
  modularizeImports: {
    '@mui/icons-material': {
      transform: '@mui/icons-material/{{member}}',
    },
    'lodash': {
      transform: 'lodash/{{member}}',
    },
  },
  experimental: {
    optimizePackageImports: ['@heroicons/react'],
  },
};
```

## 7.6 監視とプロファイリング

### Web Vitals監視
```typescript
// app/layout.tsx
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/next';

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
```

### カスタムメトリクス
```typescript
// lib/performance/metrics.ts
export function measureAPICall(endpoint: string) {
  const startTime = performance.now();
  
  return {
    end: () => {
      const duration = performance.now() - startTime;
      
      // Sentryに送信
      Sentry.addBreadcrumb({
        category: 'api',
        message: `API call to ${endpoint}`,
        level: 'info',
        data: { duration },
      });
      
      // カスタムメトリクス記録
      if (duration > 1000) {
        console.warn(`Slow API call: ${endpoint} took ${duration}ms`);
      }
    },
  };
}
```

## 7.7 パフォーマンス目標

| 指標 | 目標値 | 測定方法 |
|------|--------|----------|
| First Contentful Paint (FCP) | < 1.8s | Lighthouse |
| Largest Contentful Paint (LCP) | < 2.5s | Lighthouse |
| Time to Interactive (TTI) | < 3.8s | Lighthouse |
| API レスポンス時間 | < 200ms | カスタムメトリクス |
| AI レスポンス開始時間 | < 1s | ストリーミング |
| データベースクエリ時間 | < 100ms | Supabase Dashboard |