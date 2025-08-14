-- AI活用型日報管理システム データベーススキーマ
-- 実行順序: 1. テーブル作成 → 2. インデックス作成 → 3. RLS設定

-- ==================================================
-- 1. テーブル作成
-- ==================================================

-- users（ユーザー）
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  avatar_url TEXT,
  role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('member', 'manager', 'admin')),
  slack_user_id VARCHAR(50),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- parent_tasks（親タスク）
CREATE TABLE parent_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  start_date DATE,
  end_date DATE,
  progress_rate INTEGER DEFAULT 0 CHECK (progress_rate >= 0 AND progress_rate <= 100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- child_tasks（子タスク）
CREATE TABLE child_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_task_id UUID REFERENCES parent_tasks(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  status VARCHAR(20) DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'completed')),
  start_date DATE,
  end_date DATE,
  progress_rate INTEGER DEFAULT 0 CHECK (progress_rate >= 0 AND progress_rate <= 100),
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- todos（TODO）
CREATE TABLE todos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  child_task_id UUID REFERENCES child_tasks(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  scheduled_date DATE NOT NULL,
  estimated_minutes INTEGER NOT NULL DEFAULT 60 CHECK (estimated_minutes > 0),
  actual_minutes INTEGER CHECK (actual_minutes >= 0),
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  completion_rate INTEGER DEFAULT 0 CHECK (completion_rate >= 0 AND completion_rate <= 100),
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- daily_reports（日報）
CREATE TABLE daily_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  report_date DATE NOT NULL,
  mood_score INTEGER CHECK (mood_score >= 1 AND mood_score <= 5),
  challenges TEXT,
  tomorrow_plan TEXT,
  ai_summary TEXT,
  total_planned_minutes INTEGER DEFAULT 0 CHECK (total_planned_minutes >= 0),
  total_actual_minutes INTEGER DEFAULT 0 CHECK (total_actual_minutes >= 0),
  completion_rate INTEGER DEFAULT 0 CHECK (completion_rate >= 0 AND completion_rate <= 100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, report_date)
);

-- daily_report_todos（日報TODO実績）
CREATE TABLE daily_report_todos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  daily_report_id UUID REFERENCES daily_reports(id) ON DELETE CASCADE,
  todo_id UUID REFERENCES todos(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL CHECK (status IN ('completed', 'partial', 'cancelled')),
  actual_minutes INTEGER NOT NULL CHECK (actual_minutes >= 0),
  completion_rate INTEGER DEFAULT 0 CHECK (completion_rate >= 0 AND completion_rate <= 100),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- urgent_tasks（突発タスク）
CREATE TABLE urgent_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  daily_report_id UUID REFERENCES daily_reports(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  spent_minutes INTEGER NOT NULL CHECK (spent_minutes > 0),
  category VARCHAR(50) CHECK (category IN ('meeting', 'support', 'bug_fix', 'other')),
  converted_to_task_id UUID REFERENCES child_tasks(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ai_conversations（AI対話履歴）
CREATE TABLE ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  daily_report_id UUID REFERENCES daily_reports(id),
  conversation_type VARCHAR(20) CHECK (conversation_type IN ('report_creation', 'todo_suggestion')),
  messages JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- slack_notifications（Slack通知設定）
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

-- ==================================================
-- 2. インデックス作成
-- ==================================================

-- パフォーマンス最適化のためのインデックス
CREATE INDEX idx_parent_tasks_user_status ON parent_tasks(user_id, status);
CREATE INDEX idx_child_tasks_parent_status ON child_tasks(parent_task_id, status);
CREATE INDEX idx_todos_user_date ON todos(user_id, scheduled_date);
CREATE INDEX idx_todos_status ON todos(status);
CREATE INDEX idx_daily_reports_user_date ON daily_reports(user_id, report_date);
CREATE INDEX idx_urgent_tasks_report ON urgent_tasks(daily_report_id);
CREATE INDEX idx_ai_conversations_user_type ON ai_conversations(user_id, conversation_type);

-- ==================================================
-- 3. 更新時刻自動更新関数とトリガー
-- ==================================================

-- updated_at自動更新関数
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- 各テーブルにupdated_atトリガー設定
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_parent_tasks_updated_at BEFORE UPDATE ON parent_tasks
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_child_tasks_updated_at BEFORE UPDATE ON child_tasks
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_todos_updated_at BEFORE UPDATE ON todos
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_daily_reports_updated_at BEFORE UPDATE ON daily_reports
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_slack_notifications_updated_at BEFORE UPDATE ON slack_notifications
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();