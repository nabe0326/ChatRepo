import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const createChildTaskSchema = z.object({
  parentTaskId: z.string().min(1, '親タスクIDが必要です'),
  title: z.string().min(1, 'タイトルを入力してください'),
  description: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
})

// 子タスク一覧取得
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const parentTaskId = searchParams.get('parentTaskId')

    if (!parentTaskId) {
      return NextResponse.json(
        { error: '親タスクIDが必要です' },
        { status: 400 }
      )
    }

    // 親タスクの所有者確認
    const { data: parentTask, error: parentError } = await supabase
      .from('parent_tasks')
      .select('id')
      .eq('id', parentTaskId)
      .eq('user_id', user.id)
      .single()

    if (parentError || !parentTask) {
      return NextResponse.json(
        { error: '親タスクが見つかりません' },
        { status: 404 }
      )
    }

    const { data: childTasks, error } = await supabase
      .from('child_tasks')
      .select(`
        *,
        todos (
          id,
          title,
          status,
          estimated_minutes,
          actual_minutes,
          completion_rate
        )
      `)
      .eq('parent_task_id', parentTaskId)
      .order('sort_order')

    if (error) {
      console.error('Child tasks fetch error:', error)
      return NextResponse.json(
        { error: '子タスクの取得に失敗しました' },
        { status: 500 }
      )
    }

    // 各子タスクの進捗率を計算
    const tasksWithProgress = childTasks.map(task => {
      const todos = task.todos || []
      let averageProgress = 0
      
      if (todos.length > 0) {
        const totalProgress = todos.reduce((sum, todo) => sum + todo.completion_rate, 0)
        averageProgress = Math.round(totalProgress / todos.length)
      }

      return {
        ...task,
        progress_rate: averageProgress,
        todo_count: todos.length,
      }
    })

    return NextResponse.json({ tasks: tasksWithProgress })
  } catch (error) {
    console.error('Child tasks API error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}

// 子タスク作成
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    const body = await request.json()
    const { parentTaskId, title, description, startDate, endDate } = createChildTaskSchema.parse(body)

    // 親タスクの所有者確認
    const { data: parentTask, error: parentError } = await supabase
      .from('parent_tasks')
      .select('id')
      .eq('id', parentTaskId)
      .eq('user_id', user.id)
      .single()

    if (parentError || !parentTask) {
      return NextResponse.json(
        { error: '親タスクが見つかりません' },
        { status: 404 }
      )
    }

    // 次のソート順序を取得
    const { data: lastTask } = await supabase
      .from('child_tasks')
      .select('sort_order')
      .eq('parent_task_id', parentTaskId)
      .order('sort_order', { ascending: false })
      .limit(1)
      .single()

    const nextSortOrder = lastTask ? lastTask.sort_order + 1 : 0

    const { data: childTask, error } = await supabase
      .from('child_tasks')
      .insert({
        parent_task_id: parentTaskId,
        title,
        description,
        start_date: startDate || null,
        end_date: endDate || null,
        status: 'todo',
        progress_rate: 0,
        sort_order: nextSortOrder,
      })
      .select()
      .single()

    if (error) {
      console.error('Child task creation error:', error)
      return NextResponse.json(
        { error: '子タスクの作成に失敗しました' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      task: {
        ...childTask,
        todo_count: 0,
      },
    })
  } catch (error) {
    console.error('Child task creation error:', error)
    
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