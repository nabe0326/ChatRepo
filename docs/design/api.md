# MVP API設計

## 認証API

### POST /api/auth/register
ユーザー登録
```typescript
// Request
{
  email: string;
  password: string;
  name: string;
}

// Response
{
  user: {
    id: string;
    email: string;
    name: string;
  };
  session: {
    access_token: string;
    refresh_token: string;
  };
}
```

### POST /api/auth/login
ログイン
```typescript
// Request
{
  email: string;
  password: string;
}

// Response
{
  user: User;
  session: Session;
}
```

## タスク管理API

### GET /api/tasks/parent
親タスク一覧取得
```typescript
// Query Parameters
?status=active|completed|archived

// Response
{
  tasks: ParentTask[];
  total: number;
}
```

### POST /api/tasks/parent
親タスク作成
```typescript
// Request
{
  title: string;
  description?: string;
  startDate?: string; // YYYY-MM-DD
  endDate?: string;
}

// Response
{
  task: ParentTask;
}
```

### GET /api/tasks/child/:parentId
子タスク一覧取得
```typescript
// Response
{
  tasks: ChildTask[];
}
```

### POST /api/tasks/child
子タスク作成
```typescript
// Request
{
  parentTaskId: string;
  title: string;
  description?: string;
  startDate?: string;
  endDate?: string;
}
```

### GET /api/todos
TODO一覧取得
```typescript
// Query Parameters
?date=2024-01-01
&childTaskId=xxx
&status=pending|completed

// Response
{
  todos: Todo[];
  summary: {
    totalPlannedMinutes: number;
    totalActualMinutes: number;
    completionRate: number;
  };
}
```

### POST /api/todos
TODO作成
```typescript
// Request
{
  childTaskId: string;
  title: string;
  description?: string;
  scheduledDate: string;
  estimatedMinutes: number;
}
```

### PATCH /api/todos/:id
TODO更新
```typescript
// Request
{
  status?: string;
  actualMinutes?: number;
  completionRate?: number;
}
```

## 日報API

### GET /api/reports/:date
日報取得
```typescript
// Response
{
  report: DailyReport | null;
  todos: TodoWithTask[];
  urgentTasks: UrgentTask[];
}
```

### POST /api/reports
日報作成
```typescript
// Request
{
  reportDate: string;
  moodScore?: number;
  challenges?: string;
  tomorrowPlan?: string;
  todoUpdates: {
    todoId: string;
    status: string;
    actualMinutes: number;
    completionRate: number;
    notes?: string;
  }[];
  urgentTasks: {
    title: string;
    description?: string;
    spentMinutes: number;
    category: string;
  }[];
}
```

## AI API

### POST /api/ai/chat
AI対話
```typescript
// Request
{
  message: string;
  context?: {
    reportDate?: string;
    todos?: Todo[];
  };
  conversationType: 'report_creation' | 'todo_suggestion';
}

// Response
{
  reply: string;
  suggestions?: {
    taskId?: string;
    taskTitle?: string;
    estimatedMinutes?: number;
  };
  followUpQuestions?: string[];
}
```

### POST /api/ai/analyze-report
日報分析・TODO提案
```typescript
// Request
{
  reportId: string;
}

// Response
{
  summary: string;
  tomorrowTodos: {
    todoId?: string;
    title: string;
    estimatedMinutes: number;
    reason: string;
    priority: 'high' | 'medium' | 'low';
  }[];
  insights: {
    productivityScore: number;
    bottlenecks: string[];
    recommendations: string[];
  };
}
```

### POST /api/ai/parse-input
自然言語入力解析
```typescript
// Request
{
  input: string;
  availableTasks: {
    parentTasks: ParentTask[];
    childTasks: ChildTask[];
  };
}

// Response
{
  parsedData: {
    taskId?: string;
    taskTitle: string;
    description: string;
    estimatedMinutes?: number;
    category?: string;
  };
  confidence: number;
  clarificationNeeded?: string;
}
```

## Slack API

### POST /api/slack/connect
Slack連携
```typescript
// Request
{
  code: string; // OAuth code
}

// Response
{
  success: boolean;
  workspace: string;
  channelId: string;
}
```

### POST /api/slack/notify
通知送信
```typescript
// Request
{
  type: 'reminder' | 'report_complete' | 'morning_brief';
  userId: string;
  data?: any;
}

// Response
{
  success: boolean;
  messageTs?: string;
}
```

### POST /api/slack/slash-command
Slashコマンド処理
```typescript
// Request (from Slack)
{
  token: string;
  team_id: string;
  user_id: string;
  command: string;
  text: string;
}

// Response
{
  response_type: 'ephemeral' | 'in_channel';
  text: string;
  attachments?: any[];
}
```

## 明日準備API

### GET /api/tomorrow/suggestions
明日のTODO提案取得
```typescript
// Response
{
  suggestions: {
    carryOver: Todo[]; // 未完了TODO
    recurring: Todo[]; // 定期的なTODO
    aiGenerated: {
      title: string;
      estimatedMinutes: number;
      reason: string;
      childTaskId?: string;
    }[];
  };
  totalMinutes: number;
  warnings?: string[]; // 時間超過警告など
}
```

### POST /api/tomorrow/confirm
明日のTODO確定
```typescript
// Request
{
  todos: {
    id?: string; // 既存TODO
    childTaskId: string;
    title: string;
    estimatedMinutes: number;
    sortOrder: number;
  }[];
  urgentTaskConversions: {
    urgentTaskId: string;
    childTaskId: string;
    title: string;
  }[];
}

// Response
{
  success: boolean;
  createdTodos: Todo[];
}
```