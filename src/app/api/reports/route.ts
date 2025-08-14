import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const createReportSchema = z.object({
  reportDate: z.string().min(1, '日報日付が必要です'),
  moodScore: z.number().min(1).max(5).optional(),
  challenges: z.string().optional(),
  tomorrowPlan: z.string().optional(),
  todoUpdates: z.array(z.object({
    todoId: z.string(),
    status: z.enum(['completed', 'partial', 'cancelled']),
    actualMinutes: z.number().min(0),
    completionRate: z.number().min(0).max(100),
    notes: z.string().optional(),
  })),
  urgentTasks: z.array(z.object({
    title: z.string().min(1),
    description: z.string().optional(),
    spentMinutes: z.number().min(0),
    category: z.string().optional(),
  })).optional(),
})

// 日報一覧取得
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const date = searchParams.get('date')
    const limit = searchParams.get('limit')

    let query = supabase
      .from('daily_reports')
      .select(`
        *,
        daily_report_todos (
          *,
          todo:todos (
            *,
            child_task:child_tasks (
              *,
              parent_task:parent_tasks (*)
            )
          )
        ),
        urgent_tasks (*)
      `)
      .eq('user_id', user.id)

    if (date) {
      query = query.eq('report_date', date)
    }

    if (limit) {
      query = query.limit(parseInt(limit))
    }

    const { data: reports, error } = await query.order('report_date', { ascending: false })

    if (error) {
      console.error('Reports fetch error:', error)
      return NextResponse.json(
        { error: '日報の取得に失敗しました' },
        { status: 500 }
      )
    }

    return NextResponse.json({ reports })
  } catch (error) {
    console.error('Reports API error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}

// 日報作成
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    const body = await request.json()
    const { reportDate, moodScore, challenges, tomorrowPlan, todoUpdates, urgentTasks } = createReportSchema.parse(body)

    // 同日の日報が既に存在するかチェック
    const { data: existingReport } = await supabase
      .from('daily_reports')
      .select('id')
      .eq('user_id', user.id)
      .eq('report_date', reportDate)
      .single()

    if (existingReport) {
      return NextResponse.json(
        { error: 'この日付の日報は既に作成されています' },
        { status: 400 }
      )
    }

    // TODOの実績計算
    const totalPlannedMinutes = todoUpdates.reduce((sum, _update) => {
      // TODO情報を取得して見積もり時間を加算（簡略化のため固定値）
      return sum + 60 // 実際は各TODOの見積もり時間を取得
    }, 0)

    const totalActualMinutes = todoUpdates.reduce((sum, update) => sum + update.actualMinutes, 0)
    const completedCount = todoUpdates.filter(update => update.status === 'completed').length
    const completionRate = todoUpdates.length > 0 ? Math.round((completedCount / todoUpdates.length) * 100) : 0

    // トランザクション開始
    const { data: report, error: reportError } = await supabase
      .from('daily_reports')
      .insert({
        user_id: user.id,
        report_date: reportDate,
        mood_score: moodScore,
        challenges,
        tomorrow_plan: tomorrowPlan,
        total_planned_minutes: totalPlannedMinutes,
        total_actual_minutes: totalActualMinutes,
        completion_rate: completionRate,
      })
      .select()
      .single()

    if (reportError) {
      console.error('Report creation error:', reportError)
      return NextResponse.json(
        { error: '日報の作成に失敗しました' },
        { status: 500 }
      )
    }

    // TODO実績の記録
    if (todoUpdates.length > 0) {
      const todoReportData = todoUpdates.map(update => ({
        daily_report_id: report.id,
        todo_id: update.todoId,
        status: update.status,
        actual_minutes: update.actualMinutes,
        completion_rate: update.completionRate,
        notes: update.notes,
      }))

      const { error: todoError } = await supabase
        .from('daily_report_todos')
        .insert(todoReportData)

      if (todoError) {
        console.error('Todo report creation error:', todoError)
        // 日報は作成済みなので、エラーログのみ
      }

      // TODOのステータス更新
      for (const update of todoUpdates) {
        const todoStatus = update.status === 'completed' ? 'completed' : 
                          update.status === 'partial' ? 'in_progress' : 
                          update.status === 'cancelled' ? 'cancelled' : 'pending'

        await supabase
          .from('todos')
          .update({
            status: todoStatus,
            actual_minutes: update.actualMinutes,
            completion_rate: update.completionRate,
          })
          .eq('id', update.todoId)
          .eq('user_id', user.id)
      }
    }

    // 突発タスクの記録
    if (urgentTasks && urgentTasks.length > 0) {
      const urgentTaskData = urgentTasks.map(task => ({
        daily_report_id: report.id,
        user_id: user.id,
        title: task.title,
        description: task.description,
        spent_minutes: task.spentMinutes,
        category: task.category || 'other',
      }))

      const { error: urgentError } = await supabase
        .from('urgent_tasks')
        .insert(urgentTaskData)

      if (urgentError) {
        console.error('Urgent task creation error:', urgentError)
        // エラーログのみ
      }
    }

    return NextResponse.json({ report })
  } catch (error) {
    console.error('Report creation error:', error)
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0]?.message || 'バリデーションエラー' },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}