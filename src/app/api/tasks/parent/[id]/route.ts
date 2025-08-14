import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const updateParentTaskSchema = z.object({
  title: z.string().min(1, 'タイトルを入力してください').optional(),
  description: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  status: z.enum(['active', 'completed', 'archived']).optional(),
})

// 親タスク詳細取得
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

    const { data: parentTask, error } = await supabase
      .from('parent_tasks')
      .select(`
        *,
        child_tasks (
          *,
          todos (
            id,
            title,
            status,
            estimated_minutes,
            actual_minutes,
            completion_rate
          )
        )
      `)
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single()

    if (error) {
      console.error('Parent task fetch error:', error)
      return NextResponse.json(
        { error: '親タスクが見つかりません' },
        { status: 404 }
      )
    }

    // 進捗率を計算
    const childTasks = parentTask.child_tasks || []
    let averageProgress = 0
    
    if (childTasks.length > 0) {
      const totalProgress = childTasks.reduce((sum, child) => sum + child.progress_rate, 0)
      averageProgress = Math.round(totalProgress / childTasks.length)
    }

    return NextResponse.json({
      task: {
        ...parentTask,
        progress_rate: averageProgress,
      },
    })
  } catch (error) {
    console.error('Parent task API error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}

// 親タスク更新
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
    const { title, description, startDate, endDate, status } = updateParentTaskSchema.parse(body)

    const updateData: Record<string, string | null> = {}
    if (title !== undefined) updateData.title = title
    if (description !== undefined) updateData.description = description
    if (startDate !== undefined) updateData.start_date = startDate || null
    if (endDate !== undefined) updateData.end_date = endDate || null
    if (status !== undefined) updateData.status = status

    const { data: parentTask, error } = await supabase
      .from('parent_tasks')
      .update(updateData)
      .eq('id', params.id)
      .eq('user_id', user.id)
      .select()
      .single()

    if (error) {
      console.error('Parent task update error:', error)
      return NextResponse.json(
        { error: '親タスクの更新に失敗しました' },
        { status: 500 }
      )
    }

    return NextResponse.json({ task: parentTask })
  } catch (error) {
    console.error('Parent task update error:', error)
    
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

// 親タスク削除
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

    const { error } = await supabase
      .from('parent_tasks')
      .delete()
      .eq('id', params.id)
      .eq('user_id', user.id)

    if (error) {
      console.error('Parent task deletion error:', error)
      return NextResponse.json(
        { error: '親タスクの削除に失敗しました' },
        { status: 500 }
      )
    }

    return NextResponse.json({ message: '親タスクを削除しました' })
  } catch (error) {
    console.error('Parent task deletion error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}