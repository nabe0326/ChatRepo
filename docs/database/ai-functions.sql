-- AI機能で使用するPostgreSQL関数

-- 定期的なTODOを取得する関数
CREATE OR REPLACE FUNCTION get_recurring_todos(
  user_id UUID,
  days_back INTEGER DEFAULT 30,
  min_frequency INTEGER DEFAULT 3
)
RETURNS TABLE (
  title TEXT,
  child_task_id UUID,
  frequency BIGINT,
  avg_minutes NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    t.title,
    t.child_task_id,
    COUNT(*) as frequency,
    AVG(drt.actual_minutes)::NUMERIC as avg_minutes
  FROM todos t
  JOIN daily_report_todos drt ON t.id = drt.todo_id
  JOIN daily_reports dr ON drt.daily_report_id = dr.id
  WHERE 
    dr.user_id = get_recurring_todos.user_id
    AND dr.report_date >= CURRENT_DATE - INTERVAL '1 day' * days_back
    AND drt.status = 'completed'
  GROUP BY t.title, t.child_task_id
  HAVING COUNT(*) >= min_frequency
  ORDER BY frequency DESC, avg_minutes DESC;
END;
$$ LANGUAGE plpgsql;

-- ユーザーの作業パターンを分析する関数
CREATE OR REPLACE FUNCTION analyze_work_patterns(
  user_id UUID,
  days_back INTEGER DEFAULT 7
)
RETURNS TABLE (
  avg_daily_todos INTEGER,
  avg_completion_rate NUMERIC,
  most_productive_hour INTEGER,
  common_categories TEXT[]
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    AVG(todo_count)::INTEGER as avg_daily_todos,
    AVG(completion_rate)::NUMERIC as avg_completion_rate,
    -- Most productive hour (placeholder - would need more detailed tracking)
    9 as most_productive_hour,
    -- Common categories from urgent tasks
    ARRAY_AGG(DISTINCT ut.category) as common_categories
  FROM (
    SELECT 
      dr.report_date,
      COUNT(drt.*) as todo_count,
      AVG(drt.completion_rate) as completion_rate
    FROM daily_reports dr
    LEFT JOIN daily_report_todos drt ON dr.id = drt.daily_report_id
    WHERE 
      dr.user_id = analyze_work_patterns.user_id
      AND dr.report_date >= CURRENT_DATE - INTERVAL '1 day' * days_back
    GROUP BY dr.report_date
  ) daily_stats
  CROSS JOIN (
    SELECT DISTINCT ut.category
    FROM urgent_tasks ut
    JOIN daily_reports dr ON ut.daily_report_id = dr.id
    WHERE 
      dr.user_id = analyze_work_patterns.user_id
      AND dr.report_date >= CURRENT_DATE - INTERVAL '1 day' * days_back
    LIMIT 5
  ) categories;
END;
$$ LANGUAGE plpgsql;

-- TODO完了予測関数
CREATE OR REPLACE FUNCTION predict_todo_completion_time(
  user_id UUID,
  todo_title TEXT
)
RETURNS INTEGER AS $$
DECLARE
  predicted_minutes INTEGER;
BEGIN
  -- 類似したTODOの平均時間を計算
  SELECT AVG(drt.actual_minutes)::INTEGER
  INTO predicted_minutes
  FROM todos t
  JOIN daily_report_todos drt ON t.id = drt.todo_id
  JOIN daily_reports dr ON drt.daily_report_id = dr.id
  WHERE 
    dr.user_id = predict_todo_completion_time.user_id
    AND (
      t.title ILIKE '%' || todo_title || '%' 
      OR todo_title ILIKE '%' || t.title || '%'
    )
    AND drt.status = 'completed'
    AND dr.report_date >= CURRENT_DATE - INTERVAL '90 days';
  
  -- デフォルト値として60分を返す
  RETURN COALESCE(predicted_minutes, 60);
END;
$$ LANGUAGE plpgsql;

-- AI対話のコンテキスト情報を取得する関数
CREATE OR REPLACE FUNCTION get_user_context_for_ai(
  user_id UUID
)
RETURNS JSON AS $$
DECLARE
  context JSON;
BEGIN
  SELECT json_build_object(
    'recent_todos', (
      SELECT json_agg(json_build_object(
        'title', t.title,
        'estimated_minutes', t.estimated_minutes,
        'child_task', ct.title,
        'parent_task', pt.title
      ))
      FROM todos t
      JOIN child_tasks ct ON t.child_task_id = ct.id
      JOIN parent_tasks pt ON ct.parent_task_id = pt.id
      WHERE t.user_id = get_user_context_for_ai.user_id
        AND t.scheduled_date >= CURRENT_DATE - INTERVAL '7 days'
      ORDER BY t.scheduled_date DESC
      LIMIT 20
    ),
    'work_patterns', (
      SELECT json_build_object(
        'avg_daily_hours', AVG(dr.total_actual_minutes) / 60.0,
        'completion_rate', AVG(dr.completion_rate),
        'common_challenges', string_agg(DISTINCT dr.challenges, '; ')
      )
      FROM daily_reports dr
      WHERE dr.user_id = get_user_context_for_ai.user_id
        AND dr.report_date >= CURRENT_DATE - INTERVAL '30 days'
    ),
    'active_projects', (
      SELECT json_agg(json_build_object(
        'id', pt.id,
        'title', pt.title,
        'progress_rate', pt.progress_rate
      ))
      FROM parent_tasks pt
      WHERE pt.user_id = get_user_context_for_ai.user_id
        AND pt.status = 'active'
      ORDER BY pt.updated_at DESC
    )
  ) INTO context;
  
  RETURN context;
END;
$$ LANGUAGE plpgsql;