-- AI活用型日報管理システム Row Level Security (RLS) ポリシー
-- 前提: Supabase Authを使用、auth.uid()でユーザーIDを取得

-- ==================================================
-- 1. RLS有効化
-- ==================================================

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE parent_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE child_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE todos ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_report_todos ENABLE ROW LEVEL SECURITY;
ALTER TABLE urgent_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE slack_notifications ENABLE ROW LEVEL SECURITY;

-- ==================================================
-- 2. usersテーブルのポリシー
-- ==================================================

-- ユーザーは自分のプロフィールのみ表示可能
CREATE POLICY "Users can view own profile" ON users
  FOR SELECT USING (auth.uid() = id);

-- ユーザーは自分のプロフィールのみ更新可能
CREATE POLICY "Users can update own profile" ON users
  FOR UPDATE USING (auth.uid() = id);

-- 新規ユーザー登録時の挿入を許可
CREATE POLICY "Users can insert own profile" ON users
  FOR INSERT WITH CHECK (auth.uid() = id);

-- ==================================================
-- 3. parent_tasksテーブルのポリシー
-- ==================================================

-- ユーザーは自分の親タスクのみ表示可能
CREATE POLICY "Users can view own parent tasks" ON parent_tasks
  FOR SELECT USING (auth.uid() = user_id);

-- ユーザーは自分の親タスクのみ挿入可能
CREATE POLICY "Users can insert own parent tasks" ON parent_tasks
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ユーザーは自分の親タスクのみ更新可能
CREATE POLICY "Users can update own parent tasks" ON parent_tasks
  FOR UPDATE USING (auth.uid() = user_id);

-- ユーザーは自分の親タスクのみ削除可能
CREATE POLICY "Users can delete own parent tasks" ON parent_tasks
  FOR DELETE USING (auth.uid() = user_id);

-- ==================================================
-- 4. child_tasksテーブルのポリシー
-- ==================================================

-- ユーザーは自分の子タスクのみ表示可能
CREATE POLICY "Users can view own child tasks" ON child_tasks
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM parent_tasks 
      WHERE parent_tasks.id = child_tasks.parent_task_id 
      AND parent_tasks.user_id = auth.uid()
    )
  );

-- ユーザーは自分の親タスクに対してのみ子タスクを挿入可能
CREATE POLICY "Users can insert child tasks to own parent tasks" ON child_tasks
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM parent_tasks 
      WHERE parent_tasks.id = child_tasks.parent_task_id 
      AND parent_tasks.user_id = auth.uid()
    )
  );

-- ユーザーは自分の子タスクのみ更新可能
CREATE POLICY "Users can update own child tasks" ON child_tasks
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM parent_tasks 
      WHERE parent_tasks.id = child_tasks.parent_task_id 
      AND parent_tasks.user_id = auth.uid()
    )
  );

-- ユーザーは自分の子タスクのみ削除可能
CREATE POLICY "Users can delete own child tasks" ON child_tasks
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM parent_tasks 
      WHERE parent_tasks.id = child_tasks.parent_task_id 
      AND parent_tasks.user_id = auth.uid()
    )
  );

-- ==================================================
-- 5. todosテーブルのポリシー
-- ==================================================

-- ユーザーは自分のTODOのみ表示可能
CREATE POLICY "Users can view own todos" ON todos
  FOR SELECT USING (auth.uid() = user_id);

-- ユーザーは自分のTODOのみ挿入可能
CREATE POLICY "Users can insert own todos" ON todos
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ユーザーは自分のTODOのみ更新可能
CREATE POLICY "Users can update own todos" ON todos
  FOR UPDATE USING (auth.uid() = user_id);

-- ユーザーは自分のTODOのみ削除可能
CREATE POLICY "Users can delete own todos" ON todos
  FOR DELETE USING (auth.uid() = user_id);

-- ==================================================
-- 6. daily_reportsテーブルのポリシー
-- ==================================================

-- ユーザーは自分の日報のみ表示可能
CREATE POLICY "Users can view own daily reports" ON daily_reports
  FOR SELECT USING (auth.uid() = user_id);

-- ユーザーは自分の日報のみ挿入可能
CREATE POLICY "Users can insert own daily reports" ON daily_reports
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ユーザーは自分の日報のみ更新可能
CREATE POLICY "Users can update own daily reports" ON daily_reports
  FOR UPDATE USING (auth.uid() = user_id);

-- ユーザーは自分の日報のみ削除可能
CREATE POLICY "Users can delete own daily reports" ON daily_reports
  FOR DELETE USING (auth.uid() = user_id);

-- ==================================================
-- 7. daily_report_todosテーブルのポリシー
-- ==================================================

-- ユーザーは自分の日報TODO実績のみ表示可能
CREATE POLICY "Users can view own daily report todos" ON daily_report_todos
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM daily_reports 
      WHERE daily_reports.id = daily_report_todos.daily_report_id 
      AND daily_reports.user_id = auth.uid()
    )
  );

-- ユーザーは自分の日報TODO実績のみ挿入可能
CREATE POLICY "Users can insert own daily report todos" ON daily_report_todos
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM daily_reports 
      WHERE daily_reports.id = daily_report_todos.daily_report_id 
      AND daily_reports.user_id = auth.uid()
    )
  );

-- ユーザーは自分の日報TODO実績のみ更新可能
CREATE POLICY "Users can update own daily report todos" ON daily_report_todos
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM daily_reports 
      WHERE daily_reports.id = daily_report_todos.daily_report_id 
      AND daily_reports.user_id = auth.uid()
    )
  );

-- ユーザーは自分の日報TODO実績のみ削除可能
CREATE POLICY "Users can delete own daily report todos" ON daily_report_todos
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM daily_reports 
      WHERE daily_reports.id = daily_report_todos.daily_report_id 
      AND daily_reports.user_id = auth.uid()
    )
  );

-- ==================================================
-- 8. urgent_tasksテーブルのポリシー
-- ==================================================

-- ユーザーは自分の突発タスクのみ表示可能
CREATE POLICY "Users can view own urgent tasks" ON urgent_tasks
  FOR SELECT USING (auth.uid() = user_id);

-- ユーザーは自分の突発タスクのみ挿入可能
CREATE POLICY "Users can insert own urgent tasks" ON urgent_tasks
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ユーザーは自分の突発タスクのみ更新可能
CREATE POLICY "Users can update own urgent tasks" ON urgent_tasks
  FOR UPDATE USING (auth.uid() = user_id);

-- ユーザーは自分の突発タスクのみ削除可能
CREATE POLICY "Users can delete own urgent tasks" ON urgent_tasks
  FOR DELETE USING (auth.uid() = user_id);

-- ==================================================
-- 9. ai_conversationsテーブルのポリシー
-- ==================================================

-- ユーザーは自分のAI対話履歴のみ表示可能
CREATE POLICY "Users can view own ai conversations" ON ai_conversations
  FOR SELECT USING (auth.uid() = user_id);

-- ユーザーは自分のAI対話履歴のみ挿入可能
CREATE POLICY "Users can insert own ai conversations" ON ai_conversations
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ユーザーは自分のAI対話履歴のみ更新可能
CREATE POLICY "Users can update own ai conversations" ON ai_conversations
  FOR UPDATE USING (auth.uid() = user_id);

-- ユーザーは自分のAI対話履歴のみ削除可能
CREATE POLICY "Users can delete own ai conversations" ON ai_conversations
  FOR DELETE USING (auth.uid() = user_id);

-- ==================================================
-- 10. slack_notificationsテーブルのポリシー
-- ==================================================

-- ユーザーは自分のSlack通知設定のみ表示可能
CREATE POLICY "Users can view own slack notifications" ON slack_notifications
  FOR SELECT USING (auth.uid() = user_id);

-- ユーザーは自分のSlack通知設定のみ挿入可能
CREATE POLICY "Users can insert own slack notifications" ON slack_notifications
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ユーザーは自分のSlack通知設定のみ更新可能
CREATE POLICY "Users can update own slack notifications" ON slack_notifications
  FOR UPDATE USING (auth.uid() = user_id);

-- ユーザーは自分のSlack通知設定のみ削除可能
CREATE POLICY "Users can delete own slack notifications" ON slack_notifications
  FOR DELETE USING (auth.uid() = user_id);