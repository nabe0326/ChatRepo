# MVP 実装設計

## 5.1 AI対話型日報作成の実装

### 対話フロー状態管理
```typescript
interface ConversationState {
  stage: 'initial' | 'task_matching' | 'detail_gathering' | 'time_estimation' | 'summary';
  messages: Message[];
  currentContext: {
    identifiedTask?: {
      parentId: string;
      childId: string;
      confidence: number;
    };
    workDetails?: string;
    estimatedMinutes?: number;
    category?: 'planned' | 'urgent';
  };
}

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  suggestions?: Suggestion[];
}

interface Suggestion {
  type: 'task' | 'time' | 'action';
  value: any;
  label: string;
}
```

### プロンプトテンプレート
```typescript
const PROMPT_TEMPLATES = {
  initial: `
あなたは日報作成を支援するアシスタントです。
ユーザーの入力から作業内容を理解し、適切な質問で詳細を引き出してください。

ユーザーの回答: {userInput}
利用可能なタスク: {availableTasks}

以下の形式でJSONを返してください:
{
  "reply": "返答メッセージ",
  "suggestions": [{"type": "task", "value": "task_id", "label": "タスク名"}],
  "nextStage": "task_matching" | "detail_gathering",
  "confidence": 0.0-1.0
}
`,
  
  taskMatching: `
ユーザーの作業内容: {workDescription}
候補タスク: {candidateTasks}
ユーザーの回答: {userInput}

タスクが特定できた場合は詳細を聞き、できない場合は候補を提示してください。
`,
  
  detailGathering: `
特定されたタスク: {identifiedTask}
これまでの会話: {conversationHistory}
ユーザーの回答: {userInput}

作業の詳細（何を達成したか、課題はあったか）を自然に聞き出してください。
`,
  
  timeEstimation: `
作業内容: {workSummary}
過去の類似作業時間: {historicalData}
ユーザーの回答: {userInput}

作業時間を確認し、妥当性を判断してください。
`
};
```

### React コンポーネント実装
```typescript
// components/features/report/AIChatInterface.tsx
export const AIChatInterface: React.FC = () => {
  const [conversation, setConversation] = useState<ConversationState>({
    stage: 'initial',
    messages: [{
      id: '1',
      role: 'assistant',
      content: '今日はどんな作業をされましたか？',
      timestamp: new Date(),
    }],
    currentContext: {},
  });
  
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  const handleSend = async () => {
    if (!input.trim() || isLoading) return;
    
    // ユーザーメッセージを追加
    const userMessage: Message = {
      id: generateId(),
      role: 'user',
      content: input,
      timestamp: new Date(),
    };
    
    setConversation(prev => ({
      ...prev,
      messages: [...prev.messages, userMessage],
    }));
    
    setInput('');
    setIsLoading(true);
    
    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: input,
          context: conversation.currentContext,
          conversationType: 'report_creation',
          stage: conversation.stage,
        }),
      });
      
      const data = await response.json();
      
      // AIメッセージを追加
      const aiMessage: Message = {
        id: generateId(),
        role: 'assistant',
        content: data.reply,
        timestamp: new Date(),
        suggestions: data.suggestions,
      };
      
      setConversation(prev => ({
        stage: data.nextStage || prev.stage,
        messages: [...prev.messages, aiMessage],
        currentContext: {
          ...prev.currentContext,
          ...data.updatedContext,
        },
      }));
    } catch (error) {
      console.error('AI chat error:', error);
    } finally {
      setIsLoading(false);
    }
  };
  
  return (
    <div className="flex flex-col h-[600px]">
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {conversation.messages.map((message) => (
          <ChatMessage key={message.id} message={message} />
        ))}
        {isLoading && <LoadingIndicator />}
      </div>
      
      <div className="border-t p-4">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSend()}
            placeholder="メッセージを入力..."
            className="flex-1 px-4 py-2 border rounded-lg"
          />
          <button
            onClick={handleSend}
            disabled={isLoading || !input.trim()}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg"
          >
            送信
          </button>
        </div>
        
        {conversation.messages[conversation.messages.length - 1]?.suggestions && (
          <div className="mt-2 flex gap-2">
            {conversation.messages[conversation.messages.length - 1].suggestions.map((s, i) => (
              <button
                key={i}
                onClick={() => setInput(s.label)}
                className="px-3 py-1 bg-gray-100 rounded-full text-sm"
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
```

## 5.2 TODO管理システム

### Zustand Store設計
```typescript
// stores/todoStore.ts
interface TodoStore {
  todos: Todo[];
  isLoading: boolean;
  
  // Actions
  fetchTodos: (date: string) => Promise<void>;
  createTodo: (todo: CreateTodoInput) => Promise<void>;
  updateTodo: (id: string, updates: UpdateTodoInput) => Promise<void>;
  deleteTodo: (id: string) => Promise<void>;
  reorderTodos: (todos: Todo[]) => void;
  
  // Computed
  getTodosByStatus: (status: TodoStatus) => Todo[];
  getTotalMinutes: () => { planned: number; actual: number };
  getCompletionRate: () => number;
}

export const useTodoStore = create<TodoStore>((set, get) => ({
  todos: [],
  isLoading: false,
  
  fetchTodos: async (date) => {
    set({ isLoading: true });
    try {
      const response = await fetch(`/api/todos?date=${date}`);
      const data = await response.json();
      set({ todos: data.todos });
    } finally {
      set({ isLoading: false });
    }
  },
  
  updateTodo: async (id, updates) => {
    // Optimistic update
    set((state) => ({
      todos: state.todos.map((todo) =>
        todo.id === id ? { ...todo, ...updates } : todo
      ),
    }));
    
    try {
      await fetch(`/api/todos/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
    } catch (error) {
      // Rollback on error
      get().fetchTodos(new Date().toISOString().split('T')[0]);
    }
  },
  
  // ... 他のアクション
}));
```

### ドラッグ&ドロップ実装
```typescript
// components/features/todo/TodoList.tsx
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';

export const TodoList: React.FC = () => {
  const { todos, reorderTodos } = useTodoStore();
  
  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return;
    
    const items = Array.from(todos);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);
    
    // 並び順を更新
    const reorderedTodos = items.map((item, index) => ({
      ...item,
      sortOrder: index,
    }));
    
    reorderTodos(reorderedTodos);
  };
  
  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <Droppable droppableId="todos">
        {(provided) => (
          <div {...provided.droppableProps} ref={provided.innerRef}>
            {todos.map((todo, index) => (
              <Draggable key={todo.id} draggableId={todo.id} index={index}>
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.draggableProps}
                    {...provided.dragHandleProps}
                    className={`
                      p-4 mb-2 bg-white rounded-lg shadow
                      ${snapshot.isDragging ? 'opacity-50' : ''}
                    `}
                  >
                    <TodoItem todo={todo} />
                  </div>
                )}
              </Draggable>
            ))}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </DragDropContext>
  );
};
```

## 5.3 Slack連携

### Slack App設定
```typescript
// lib/slack/client.ts
import { WebClient } from '@slack/web-api';
import { createHmac } from 'crypto';

export class SlackClient {
  private client: WebClient;
  
  constructor(token: string) {
    this.client = new WebClient(token);
  }
  
  async sendReminder(userId: string, channelId: string) {
    const blocks = [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '📝 *本日の日報作成をお忘れなく！*',
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '今日の作業を振り返って、日報を作成しましょう。',
        },
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: '日報を作成' },
            url: `${process.env.NEXT_PUBLIC_APP_URL}/reports/new`,
            style: 'primary',
          },
          {
            type: 'button',
            text: { type: 'plain_text', text: '今日のTODOを確認' },
            url: `${process.env.NEXT_PUBLIC_APP_URL}/`,
          },
        ],
      },
    ];
    
    return await this.client.chat.postMessage({
      channel: channelId,
      blocks,
      text: '日報作成リマインダー',
    });
  }
  
  async postDailyReport(report: DailyReport, todos: Todo[]) {
    const completedTodos = todos.filter(t => t.status === 'completed');
    const blocks = [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: `${report.user.name}さんの日報 (${formatDate(report.reportDate)})`,
        },
      },
      {
        type: 'section',
        fields: [
          {
            type: 'mrkdwn',
            text: `*完了タスク*\n${completedTodos.length}件`,
          },
          {
            type: 'mrkdwn',
            text: `*作業時間*\n${Math.floor(report.totalActualMinutes / 60)}時間${report.totalActualMinutes % 60}分`,
          },
          {
            type: 'mrkdwn',
            text: `*完了率*\n${report.completionRate}%`,
          },
          {
            type: 'mrkdwn',
            text: `*気分*\n${'⭐'.repeat(report.moodScore || 3)}`,
          },
        ],
      },
    ];
    
    if (report.challenges) {
      blocks.push({
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*課題・困ったこと*\n${report.challenges}`,
        },
      });
    }
    
    // ... 残りのブロック構築
    
    return await this.client.chat.postMessage({
      channel: report.slackChannelId,
      blocks,
      text: `${report.user.name}さんが日報を作成しました`,
    });
  }
}

// Slash Command検証
export function verifySlackRequest(
  timestamp: string,
  body: string,
  signature: string
): boolean {
  const sigBasestring = 'v0:' + timestamp + ':' + body;
  const mySignature = 'v0=' + createHmac('sha256', process.env.SLACK_SIGNING_SECRET!)
    .update(sigBasestring)
    .digest('hex');
  
  return mySignature === signature;
}
```

### Slashコマンドハンドラー
```typescript
// app/api/slack/slash-command/route.ts
export async function POST(request: Request) {
  const body = await request.text();
  const params = new URLSearchParams(body);
  
  // リクエスト検証
  const timestamp = request.headers.get('x-slack-request-timestamp')!;
  const signature = request.headers.get('x-slack-signature')!;
  
  if (!verifySlackRequest(timestamp, body, signature)) {
    return new Response('Unauthorized', { status: 401 });
  }
  
  const command = params.get('command');
  const text = params.get('text');
  const userId = params.get('user_id');
  
  switch (command) {
    case '/today':
      return handleTodayCommand(userId!);
    case '/report':
      return handleReportCommand(userId!, text!);
    default:
      return new Response('Unknown command', { status: 400 });
  }
}

async function handleTodayCommand(slackUserId: string) {
  // ユーザーの今日のTODOを取得
  const user = await getUserBySlackId(slackUserId);
  const todos = await getTodaysTodos(user.id);
  
  const blocks = todos.map(todo => ({
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: `${todo.status === 'completed' ? '✅' : '⬜'} ${todo.title} (${todo.estimatedMinutes}分)`,
    },
  }));
  
  return new Response(JSON.stringify({
    response_type: 'ephemeral',
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: '今日のTODO' },
      },
      ...blocks,
    ],
  }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
```

## 5.4 明日準備機能

### AI分析エンジン
```typescript
// lib/ai/tomorrowPlanner.ts
export class TomorrowPlanner {
  constructor(private openai: OpenAI) {}
  
  async generateSuggestions(
    report: DailyReport,
    incompleteTodos: Todo[],
    recentReports: DailyReport[],
    urgentTasks: UrgentTask[]
  ): Promise<TomorrowSuggestions> {
    const prompt = this.buildPrompt({
      todaysSummary: this.summarizeToday(report),
      incompleteTodos: this.formatIncompleteTodos(incompleteTodos),
      patterns: this.analyzePatterns(recentReports),
      urgentTasks: this.formatUrgentTasks(urgentTasks),
    });
    
    const completion = await this.openai.chat.completions.create({
      model: 'gpt-4-turbo-preview',
      messages: [
        { role: 'system', content: TOMORROW_PLANNER_SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
    });
    
    const suggestions = JSON.parse(completion.choices[0].message.content!);
    
    return {
      carryOver: incompleteTodos.filter(t => suggestions.carryOverIds.includes(t.id)),
      aiGenerated: suggestions.newTodos.map((t: any) => ({
        title: t.title,
        estimatedMinutes: t.estimatedMinutes,
        reason: t.reason,
        priority: t.priority,
        childTaskId: this.findBestMatchingTask(t.title),
      })),
      insights: suggestions.insights,
      warnings: this.generateWarnings(suggestions),
    };
  }
  
  private analyzePatterns(reports: DailyReport[]): WorkPatterns {
    // 過去の日報から作業パターンを分析
    const avgWorkMinutes = reports.reduce((sum, r) => sum + r.totalActualMinutes, 0) / reports.length;
    const commonDelays = this.findCommonDelays(reports);
    const productiveTimes = this.findProductiveTimes(reports);
    
    return {
      avgWorkMinutes,
      commonDelays,
      productiveTimes,
      urgentTaskFrequency: this.calculateUrgentTaskFrequency(reports),
    };
  }
}
```

## 5.5 エラーハンドリング・監視

### グローバルエラーハンドラー
```typescript
// app/error.tsx
'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  
  return (
    <div className="flex flex-col items-center justify-center min-h-screen">
      <h2 className="text-2xl font-bold mb-4">エラーが発生しました</h2>
      <p className="text-gray-600 mb-8">申し訳ございません。問題が発生しました。</p>
      <button
        onClick={reset}
        className="px-4 py-2 bg-blue-500 text-white rounded-lg"
      >
        もう一度試す
      </button>
    </div>
  );
}
```

### API エラーハンドリング
```typescript
// lib/api/errorHandler.ts
export class APIError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public code?: string
  ) {
    super(message);
    this.name = 'APIError';
  }
}

export function handleAPIError(error: unknown): Response {
  console.error('API Error:', error);
  
  if (error instanceof APIError) {
    return new Response(
      JSON.stringify({
        error: error.message,
        code: error.code,
      }),
      {
        status: error.statusCode,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
  
  if (error instanceof z.ZodError) {
    return new Response(
      JSON.stringify({
        error: 'Validation error',
        details: error.errors,
      }),
      {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
  
  // Sentry に送信
  Sentry.captureException(error);
  
  return new Response(
    JSON.stringify({
      error: 'Internal server error',
    }),
    {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}
```