import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

// 特定日の日報詳細取得
export async function GET(
  request: NextRequest,
  { params }: { params: { date: string } }
) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    // 日報取得
    const { data: report, error: reportError } = await supabase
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
      .eq('report_date', params.date)
      .single()

    // その日のTODO一覧も取得（日報に記録されていないTODOも含む）
    const { data: todos, error: todosError } = await supabase
      .from('todos')
      .select(`
        *,
        child_task:child_tasks (
          *,
          parent_task:parent_tasks (*)
        )
      `)
      .eq('user_id', user.id)
      .eq('scheduled_date', params.date)
      .order('sort_order')

    if (todosError) {
      console.error('Todos fetch error:', todosError)
    }

    // 突発タスクも取得（日報に記録されていない場合も）
    const { data: urgentTasks } = report ? { data: null } : await supabase
      .from('urgent_tasks')
      .select('*')
      .eq('user_id', user.id)
      .eq('created_at', params.date) // 仮の条件

    return NextResponse.json({
      report: reportError ? null : report,
      todos: todos || [],
      urgentTasks: urgentTasks || [],
    })
  } catch (error) {
    console.error('Report detail API error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}

// 日報更新
export async function PATCH(
  request: NextRequest,
  { params }: { params: { date: string } }
) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    const body = await request.json()
    const { moodScore, challenges, tomorrowPlan } = body

    const updateData: Record<string, string | number> = {}
    if (moodScore !== undefined) updateData.mood_score = moodScore
    if (challenges !== undefined) updateData.challenges = challenges
    if (tomorrowPlan !== undefined) updateData.tomorrow_plan = tomorrowPlan

    const { data: report, error } = await supabase
      .from('daily_reports')
      .update(updateData)
      .eq('user_id', user.id)
      .eq('report_date', params.date)
      .select()
      .single()

    if (error) {
      console.error('Report update error:', error)
      return NextResponse.json(
        { error: '日報の更新に失敗しました' },
        { status: 500 }
      )
    }

    return NextResponse.json({ report })
  } catch (error) {
    console.error('Report update error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}

// 日報削除
export async function DELETE(
  request: NextRequest,
  { params }: { params: { date: string } }
) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    const { error } = await supabase
      .from('daily_reports')
      .delete()
      .eq('user_id', user.id)
      .eq('report_date', params.date)

    if (error) {
      console.error('Report deletion error:', error)
      return NextResponse.json(
        { error: '日報の削除に失敗しました' },
        { status: 500 }
      )
    }

    return NextResponse.json({ message: '日報を削除しました' })
  } catch (error) {
    console.error('Report deletion error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}