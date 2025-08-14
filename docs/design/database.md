# MVP データベース設計

## テーブル定義

### users（ユーザー）
```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  avatar_url TEXT,
  role VARCHAR(20) DEFAULT 'member', -- member, manager, admin
  slack_user_id VARCHAR(50),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### parent_tasks（親タスク）
```sql
CREATE TABLE parent_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  status VARCHAR(20) DEFAULT 'active', -- active, completed, archived
  start_date DATE,
  end_date DATE,
  progress_rate INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### child_tasks（子タスク）
```sql
CREATE TABLE child_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_task_id UUID REFERENCES parent_tasks(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  status VARCHAR(20) DEFAULT 'todo', -- todo, in_progress, completed
  start_date DATE,
  end_date DATE,
  progress_rate INTEGER DEFAULT 0,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### todos（TODO）
```sql
CREATE TABLE todos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  child_task_id UUID REFERENCES child_tasks(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  scheduled_date DATE NOT NULL,
  estimated_minutes INTEGER NOT NULL DEFAULT 60,
  actual_minutes INTEGER,
  status VARCHAR(20) DEFAULT 'pending', -- pending, in_progress, completed, cancelled
  completion_rate INTEGER DEFAULT 0, -- 0-100
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- インデックス
CREATE INDEX idx_todos_user_date ON todos(user_id, scheduled_date);
CREATE INDEX idx_todos_status ON todos(status);
```

### daily_reports（日報）
```sql
CREATE TABLE daily_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  report_date DATE NOT NULL,
  mood_score INTEGER CHECK (mood_score >= 1 AND mood_score <= 5),
  challenges TEXT,
  tomorrow_plan TEXT,
  ai_summary TEXT,
  total_planned_minutes INTEGER DEFAULT 0,
  total_actual_minutes INTEGER DEFAULT 0,
  completion_rate INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, report_date)
);
```

### daily_report_todos（日報TODO実績）
```sql
CREATE TABLE daily_report_todos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  daily_report_id UUID REFERENCES daily_reports(id) ON DELETE CASCADE,
  todo_id UUID REFERENCES todos(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL, -- completed, partial, cancelled
  actual_minutes INTEGER NOT NULL,
  completion_rate INTEGER DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### urgent_tasks（突発タスク）
```sql
CREATE TABLE urgent_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  daily_report_id UUID REFERENCES daily_reports(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  spent_minutes INTEGER NOT NULL,
  category VARCHAR(50), -- meeting, support, bug_fix, other
  converted_to_task_id UUID REFERENCES child_tasks(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### ai_conversations（AI対話履歴）
```sql
CREATE TABLE ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  daily_report_id UUID REFERENCES daily_reports(id),
  conversation_type VARCHAR(20), -- report_creation, todo_suggestion
  messages JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### slack_notifications（Slack通知設定）
```sql
CREATE TABLE slack_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  channel_id VARCHAR(50),
  daily_reminder_time TIME DEFAULT '17:00',
  morning_briefing_time TIME DEFAULT '09:00',
  is_daily_reminder_enabled BOOLEAN DEFAULT true,
  is_morning_briefing_enabled BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## Row Level Security (RLS) ポリシー

```sql
-- usersテーブル
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own profile" ON users
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON users
  FOR UPDATE USING (auth.uid() = id);

-- parent_tasksテーブル
ALTER TABLE parent_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own tasks" ON parent_tasks
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own tasks" ON parent_tasks
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own tasks" ON parent_tasks
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own tasks" ON parent_tasks
  FOR DELETE USING (auth.uid() = user_id);

-- 同様のポリシーを他のテーブルにも適用
```

## インデックス戦略

```sql
-- パフォーマンス最適化のためのインデックス
CREATE INDEX idx_parent_tasks_user_status ON parent_tasks(user_id, status);
CREATE INDEX idx_child_tasks_parent_status ON child_tasks(parent_task_id, status);
CREATE INDEX idx_daily_reports_user_date ON daily_reports(user_id, report_date);
CREATE INDEX idx_urgent_tasks_report ON urgent_tasks(daily_report_id);
CREATE INDEX idx_ai_conversations_user_type ON ai_conversations(user_id, conversation_type);
```