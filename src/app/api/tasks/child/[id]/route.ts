import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const updateChildTaskSchema = z.object({
  title: z.string().min(1, 'タイトルを入力してください').optional(),
  description: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  status: z.enum(['todo', 'in_progress', 'completed']).optional(),
})

// 子タスク詳細取得
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    const { data: childTask, error } = await supabase
      .from('child_tasks')
      .select(`
        *,
        parent_tasks!inner (
          id,
          title,
          user_id
        ),
        todos (
          *
        )
      `)
      .eq('id', params.id)
      .eq('parent_tasks.user_id', user.id)
      .single()

    if (error) {
      console.error('Child task fetch error:', error)
      return NextResponse.json(
        { error: '子タスクが見つかりません' },
        { status: 404 }
      )
    }

    // 進捗率を計算
    const todos = childTask.todos || []
    let averageProgress = 0
    
    if (todos.length > 0) {
      const totalProgress = todos.reduce((sum, todo) => sum + todo.completion_rate, 0)
      averageProgress = Math.round(totalProgress / todos.length)
    }

    return NextResponse.json({
      task: {
        ...childTask,
        progress_rate: averageProgress,
        todo_count: todos.length,
      },
    })
  } catch (error) {
    console.error('Child task API error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}

// 子タスク更新
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    const body = await request.json()
    const { title, description, startDate, endDate, status } = updateChildTaskSchema.parse(body)

    // 子タスクの所有者確認
    const { data: childTask, error: checkError } = await supabase
      .from('child_tasks')
      .select(`
        id,
        parent_tasks!inner (
          user_id
        )
      `)
      .eq('id', params.id)
      .eq('parent_tasks.user_id', user.id)
      .single()

    if (checkError || !childTask) {
      return NextResponse.json(
        { error: '子タスクが見つかりません' },
        { status: 404 }
      )
    }

    const updateData: Record<string, string | null> = {}
    if (title !== undefined) updateData.title = title
    if (description !== undefined) updateData.description = description
    if (startDate !== undefined) updateData.start_date = startDate || null
    if (endDate !== undefined) updateData.end_date = endDate || null
    if (status !== undefined) updateData.status = status

    const { data: updatedTask, error } = await supabase
      .from('child_tasks')
      .update(updateData)
      .eq('id', params.id)
      .select()
      .single()

    if (error) {
      console.error('Child task update error:', error)
      return NextResponse.json(
        { error: '子タスクの更新に失敗しました' },
        { status: 500 }
      )
    }

    return NextResponse.json({ task: updatedTask })
  } catch (error) {
    console.error('Child task update error:', error)
    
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

// 子タスク削除
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    // 子タスクの所有者確認
    const { data: childTask, error: checkError } = await supabase
      .from('child_tasks')
      .select(`
        id,
        parent_tasks!inner (
          user_id
        )
      `)
      .eq('id', params.id)
      .eq('parent_tasks.user_id', user.id)
      .single()

    if (checkError || !childTask) {
      return NextResponse.json(
        { error: '子タスクが見つかりません' },
        { status: 404 }
      )
    }

    const { error } = await supabase
      .from('child_tasks')
      .delete()
      .eq('id', params.id)

    if (error) {
      console.error('Child task deletion error:', error)
      return NextResponse.json(
        { error: '子タスクの削除に失敗しました' },
        { status: 500 }
      )
    }

    return NextResponse.json({ message: '子タスクを削除しました' })
  } catch (error) {
    console.error('Child task deletion error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}