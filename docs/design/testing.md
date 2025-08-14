# MVP テスト戦略

## 8.1 テスト方針

### テストピラミッド
```
         /\
        /E2E\      (10%) - 主要なユーザーフロー
       /______\
      /統合テスト\   (30%) - API、DB連携
     /____________\
    /  単体テスト   \  (60%) - ビジネスロジック、ユーティリティ
   /________________\
```

### カバレッジ目標
- 全体: 80%以上
- ビジネスロジック: 90%以上
- API: 85%以上
- UI: 70%以上

## 8.2 単体テスト

### ビジネスロジックテスト
```typescript
// __tests__/lib/ai/tomorrowPlanner.test.ts
import { TomorrowPlanner } from '@/lib/ai/tomorrowPlanner';

describe('TomorrowPlanner', () => {
  let planner: TomorrowPlanner;
  
  beforeEach(() => {
    const mockOpenAI = {
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [{
              message: {
                content: JSON.stringify({
                  carryOverIds: ['todo1', 'todo2'],
                  newTodos: [{
                    title: '新規TODO',
                    estimatedMinutes: 60,
                    reason: 'プロジェクト継続のため',
                    priority: 'high',
                  }],
                }),
              },
            }],
          }),
        },
      },
    };
    planner = new TomorrowPlanner(mockOpenAI as any);
  });
  
  describe('generateSuggestions', () => {
    it('未完了TODOを繰り越しリストに含める', async () => {
      const incompleteTodos = [
        { id: 'todo1', status: 'in_progress' },
        { id: 'todo2', status: 'pending' },
      ];
      
      const suggestions = await planner.generateSuggestions(
        mockReport,
        incompleteTodos,
        [],
        []
      );
      
      expect(suggestions.carryOver).toHaveLength(2);
      expect(suggestions.carryOver[0].id).toBe('todo1');
    });
    
    it('作業パターンを分析して新規TODOを提案する', async () => {
      const recentReports = generateMockReports(7);
      
      const suggestions = await planner.generateSuggestions(
        mockReport,
        [],
        recentReports,
        []
      );
      
      expect(suggestions.aiGenerated).toHaveLength(1);
      expect(suggestions.aiGenerated[0].estimatedMinutes).toBe(60);
    });
  });
});
```

### Zodスキーマテスト
```typescript
// __tests__/lib/validations/todo.test.ts
import { createTodoSchema } from '@/lib/validations/todo';

describe('createTodoSchema', () => {
  it('正しい入力を受け入れる', () => {
    const validInput = {
      childTaskId: '123e4567-e89b-12d3-a456-426614174000',
      title: 'テストTODO',
      scheduledDate: '2024-01-15',
      estimatedMinutes: 60,
    };
    
    expect(() => createTodoSchema.parse(validInput)).not.toThrow();
  });
  
  it('無効なUUIDを拒否する', () => {
    const invalidInput = {
      childTaskId: 'invalid-uuid',
      title: 'テストTODO',
      scheduledDate: '2024-01-15',
      estimatedMinutes: 60,
    };
    
    expect(() => createTodoSchema.parse(invalidInput)).toThrow('無効なタスクIDです');
  });
  
  it('時間制限を検証する', () => {
    const tooLong = { ...validInput, estimatedMinutes: 500 };
    expect(() => createTodoSchema.parse(tooLong)).toThrow('最大8時間まで');
    
    const tooShort = { ...validInput, estimatedMinutes: 10 };
    expect(() => createTodoSchema.parse(tooShort)).toThrow('最小15分から');
  });
});
```

## 8.3 統合テスト

### API統合テスト
```typescript
// __tests__/api/todos.test.ts
import { createMocks } from 'node-mocks-http';
import { POST } from '@/app/api/todos/route';

// Supabaseモック
jest.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      getSession: jest.fn().mockResolvedValue({
        data: { session: { user: { id: 'test-user-id' } } },
      }),
    },
    from: jest.fn(() => ({
      insert: jest.fn().mockResolvedValue({ data: mockTodo, error: null }),
      select: jest.fn().mockResolvedValue({ data: [mockTodo], error: null }),
    })),
  }),
}));

describe('/api/todos', () => {
  describe('POST', () => {
    it('新しいTODOを作成できる', async () => {
      const { req } = createMocks({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: {
          childTaskId: 'task-id',
          title: '新規TODO',
          scheduledDate: '2024-01-15',
          estimatedMinutes: 60,
        },
      });
      
      const response = await POST(req as any);
      const data = await response.json();
      
      expect(response.status).toBe(200);
      expect(data.todo.title).toBe('新規TODO');
    });
    
    it('認証なしでエラーを返す', async () => {
      // 認証失敗をモック
      jest.mocked(createClient).mockReturnValueOnce({
        auth: {
          getSession: jest.fn().mockResolvedValue({
            data: { session: null },
          }),
        },
      } as any);
      
      const { req } = createMocks({ method: 'POST' });
      const response = await POST(req as any);
      
      expect(response.status).toBe(401);
    });
  });
});
```

### データベース統合テスト
```typescript
// __tests__/integration/database.test.ts
import { createTestClient } from '@/test/utils/supabase';

describe('Database Integration', () => {
  let client;
  let testUserId;
  
  beforeAll(async () => {
    client = createTestClient();
    // テストユーザー作成
    const { data } = await client.auth.signUp({
      email: 'test@example.com',
      password: 'testpass123',
    });
    testUserId = data.user.id;
  });
  
  afterAll(async () => {
    // テストデータクリーンアップ
    await client.from('users').delete().eq('id', testUserId);
  });
  
  it('3階層タスク構造を正しく作成・取得できる', async () => {
    // 親タスク作成
    const { data: parentTask } = await client
      .from('parent_tasks')
      .insert({ user_id: testUserId, title: 'テストプロジェクト' })
      .select()
      .single();
    
    // 子タスク作成
    const { data: childTask } = await client
      .from('child_tasks')
      .insert({ parent_task_id: parentTask.id, title: 'サブタスク' })
      .select()
      .single();
    
    // TODO作成
    const { data: todo } = await client
      .from('todos')
      .insert({
        child_task_id: childTask.id,
        user_id: testUserId,
        title: 'TODO項目',
        scheduled_date: '2024-01-15',
        estimated_minutes: 60,
      })
      .select(`
        *,
        child_task:child_tasks (
          *,
          parent_task:parent_tasks (*)
        )
      `)
      .single();
    
    expect(todo.child_task.parent_task.title).toBe('テストプロジェクト');
  });
});
```

## 8.4 E2Eテスト

### Playwright設定
```typescript
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  use: {
    baseURL: 'http://localhost:3000',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['iPhone 13'] } },
  ],
});
```

### 主要フローテスト
```typescript
// e2e/daily-report-flow.test.ts
import { test, expect } from '@playwright/test';

test.describe('日報作成フロー', () => {
  test.beforeEach(async ({ page }) => {
    // ログイン
    await page.goto('/login');
    await page.fill('input[name="email"]', 'test@example.com');
    await page.fill('input[name="password"]', 'password123');
    await page.click('button[type="submit"]');
    await page.waitForURL('/');
  });
  
  test('AI対話で日報を作成できる', async ({ page }) => {
    // 日報作成画面へ
    await page.click('text=日報作成');
    await page.waitForURL('/reports/new');
    
    // AI対話モードに切り替え
    await page.click('text=AI対話入力');
    
    // AI対話開始
    await expect(page.locator('text=今日はどんな作業をされましたか？')).toBeVisible();
    
    // ユーザー入力
    await page.fill('input[placeholder="メッセージを入力..."]', 'APIの実装を進めました');
    await page.click('button:has-text("送信")');
    
    // AIレスポンスを待つ
    await expect(page.locator('text=決済システム開発')).toBeVisible({ timeout: 10000 });
    
    // タスク確認
    await page.click('button:has-text("はい")');
    
    // 日報確定
    await page.click('text=日報を確定');
    
    // 完了確認
    await expect(page.locator('text=日報を作成しました')).toBeVisible();
  });
  
  test('明日の準備でTODOを調整できる', async ({ page }) => {
    // 明日準備画面へ
    await page.goto('/tomorrow');
    
    // AI提案が表示されるまで待つ
    await expect(page.locator('text=AI提案')).toBeVisible();
    
    // TODO追加
    await page.click('text=TODO追加');
    await page.fill('input[name="title"]', '追加タスク');
    await page.fill('input[name="estimatedMinutes"]', '90');
    await page.click('button:has-text("追加")');
    
    // ドラッグ&ドロップで並び替え
    const todo1 = page.locator('[data-todo-id="1"]');
    const todo2 = page.locator('[data-todo-id="2"]');
    await todo1.dragTo(todo2);
    
    // 確定
    await page.click('text=明日の予定確定');
    await expect(page.locator('text=明日の予定を確定しました')).toBeVisible();
  });
});
```

## 8.5 テスト自動化

### GitHub Actions設定
```yaml
# .github/workflows/test.yml
name: Test

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    
    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: postgres
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20'
          cache: 'npm'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Run lint
        run: npm run lint
      
      - name: Run type check
        run: npm run type-check
      
      - name: Run unit tests
        run: npm run test:unit -- --coverage
      
      - name: Run integration tests
        env:
          DATABASE_URL: postgresql://postgres:postgres@localhost:5432/test
        run: npm run test:integration
      
      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          token: ${{ secrets.CODECOV_TOKEN }}
      
      - name: Run E2E tests
        run: |
          npm run build
          npm run start &
          npx wait-on http://localhost:3000
          npm run test:e2e
      
      - name: Upload test artifacts
        if: failure()
        uses: actions/upload-artifact@v3
        with:
          name: test-results
          path: |
            test-results/
            playwright-report/
```

## 8.6 テストデータ管理

### ファクトリー関数
```typescript
// test/factories/index.ts
import { faker } from '@faker-js/faker';

export const createUser = (overrides = {}) => ({
  id: faker.string.uuid(),
  email: faker.internet.email(),
  name: faker.person.fullName(),
  role: 'member',
  createdAt: new Date(),
  ...overrides,
});

export const createTodo = (overrides = {}) => ({
  id: faker.string.uuid(),
  title: faker.lorem.sentence(),
  estimatedMinutes: faker.number.int({ min: 15, max: 240 }),
  actualMinutes: null,
  status: 'pending',
  scheduledDate: faker.date.future().toISOString().split('T')[0],
  ...overrides,
});

export const createDailyReport = (userId: string, overrides = {}) => ({
  id: faker.string.uuid(),
  userId,
  reportDate: new Date().toISOString().split('T')[0],
  moodScore: faker.number.int({ min: 1, max: 5 }),
  completionRate: faker.number.int({ min: 0, max: 100 }),
  ...overrides,
});
```

### シードデータ
```typescript
// test/seed.ts
export async function seedTestData(client: SupabaseClient) {
  const user = await client.auth.signUp({
    email: 'test@example.com',
    password: 'password123',
  });
  
  // タスク階層作成
  const parentTask = await client
    .from('parent_tasks')
    .insert({
      user_id: user.data.user.id,
      title: 'テストプロジェクト',
    })
    .select()
    .single();
  
  // 複数の子タスクとTODO作成
  for (let i = 0; i < 3; i++) {
    const childTask = await client
      .from('child_tasks')
      .insert({
        parent_task_id: parentTask.data.id,
        title: `フェーズ${i + 1}`,
      })
      .select()
      .single();
    
    for (let j = 0; j < 5; j++) {
      await client.from('todos').insert({
        child_task_id: childTask.data.id,
        user_id: user.data.user.id,
        title: `TODO ${i}-${j}`,
        scheduled_date: '2024-01-15',
        estimated_minutes: 60,
      });
    }
  }
}
```