import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const createTodoSchema = z.object({
  childTaskId: z.string().min(1, '子タスクIDが必要です'),
  title: z.string().min(1, 'タイトルを入力してください'),
  description: z.string().optional(),
  scheduledDate: z.string().min(1, '予定日を入力してください'),
  estimatedMinutes: z.number().min(1, '見積もり時間を入力してください'),
})

const updateTodoSchema = z.object({
  status: z.enum(['pending', 'in_progress', 'completed', 'cancelled']).optional(),
  actualMinutes: z.number().min(0).optional(),
  completionRate: z.number().min(0).max(100).optional(),
})

// TODO一覧取得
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
    const childTaskId = searchParams.get('childTaskId')
    const status = searchParams.get('status')

    let query = supabase
      .from('todos')
      .select(`
        *,
        child_task:child_tasks (
          *,
          parent_task:parent_tasks (*)
        )
      `)
      .eq('user_id', user.id)

    if (date) {
      query = query.eq('scheduled_date', date)
    }

    if (childTaskId) {
      query = query.eq('child_task_id', childTaskId)
    }

    if (status) {
      query = query.eq('status', status)
    }

    const { data: todos, error } = await query.order('sort_order')

    if (error) {
      console.error('Todos fetch error:', error)
      return NextResponse.json(
        { error: 'TODOの取得に失敗しました' },
        { status: 500 }
      )
    }

    // サマリー計算
    const totalPlannedMinutes = todos.reduce((sum, todo) => sum + todo.estimated_minutes, 0)
    const totalActualMinutes = todos.reduce((sum, todo) => sum + (todo.actual_minutes || 0), 0)
    const completedCount = todos.filter(todo => todo.status === 'completed').length
    const completionRate = todos.length > 0 ? Math.round((completedCount / todos.length) * 100) : 0

    return NextResponse.json({
      todos,
      summary: {
        totalPlannedMinutes,
        totalActualMinutes,
        completionRate,
      },
    })
  } catch (error) {
    console.error('Todos API error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}

// TODO作成
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    const body = await request.json()
    const { childTaskId, title, description, scheduledDate, estimatedMinutes } = createTodoSchema.parse(body)

    // 子タスクの所有者確認
    const { data: childTask, error: childError } = await supabase
      .from('child_tasks')
      .select(`
        id,
        parent_task:parent_tasks!inner (
          user_id
        )
      `)
      .eq('id', childTaskId)
      .single()

    if (childError || !childTask || childTask.parent_task.user_id !== user.id) {
      return NextResponse.json(
        { error: '子タスクが見つかりません' },
        { status: 404 }
      )
    }

    // 次のソート順序を取得
    const { data: lastTodo } = await supabase
      .from('todos')
      .select('sort_order')
      .eq('child_task_id', childTaskId)
      .eq('scheduled_date', scheduledDate)
      .order('sort_order', { ascending: false })
      .limit(1)
      .single()

    const nextSortOrder = lastTodo ? lastTodo.sort_order + 1 : 0

    const { data: todo, error } = await supabase
      .from('todos')
      .insert({
        child_task_id: childTaskId,
        user_id: user.id,
        title,
        description,
        scheduled_date: scheduledDate,
        estimated_minutes: estimatedMinutes,
        status: 'pending',
        completion_rate: 0,
        sort_order: nextSortOrder,
      })
      .select(`
        *,
        child_task:child_tasks (
          *,
          parent_task:parent_tasks (*)
        )
      `)
      .single()

    if (error) {
      console.error('Todo creation error:', error)
      return NextResponse.json(
        { error: 'TODOの作成に失敗しました' },
        { status: 500 }
      )
    }

    return NextResponse.json({ todo })
  } catch (error) {
    console.error('Todo creation error:', error)
    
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

// TODO更新
export async function PATCH(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    const body = await request.json()
    const { todoId, ...updateData } = body
    const { status, actualMinutes, completionRate } = updateTodoSchema.parse(updateData)

    const updateFields: Record<string, string | number> = {}
    if (status !== undefined) updateFields.status = status
    if (actualMinutes !== undefined) updateFields.actual_minutes = actualMinutes
    if (completionRate !== undefined) updateFields.completion_rate = completionRate

    const { data: todo, error } = await supabase
      .from('todos')
      .update(updateFields)
      .eq('id', todoId)
      .eq('user_id', user.id)
      .select(`
        *,
        child_task:child_tasks (
          *,
          parent_task:parent_tasks (*)
        )
      `)
      .single()

    if (error) {
      console.error('Todo update error:', error)
      return NextResponse.json(
        { error: 'TODOの更新に失敗しました' },
        { status: 500 }
      )
    }

    return NextResponse.json({ todo })
  } catch (error) {
    console.error('Todo update error:', error)
    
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