import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const updateTodoSchema = z.object({
  title: z.string().min(1, 'タイトルを入力してください').optional(),
  description: z.string().optional(),
  scheduledDate: z.string().optional(),
  estimatedMinutes: z.number().min(1).optional(),
  status: z.enum(['pending', 'in_progress', 'completed', 'cancelled']).optional(),
  actualMinutes: z.number().min(0).optional(),
  completionRate: z.number().min(0).max(100).optional(),
})

// TODO詳細取得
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

    const { data: todo, error } = await supabase
      .from('todos')
      .select(`
        *,
        child_task:child_tasks (
          *,
          parent_task:parent_tasks (*)
        )
      `)
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single()

    if (error) {
      console.error('Todo fetch error:', error)
      return NextResponse.json(
        { error: 'TODOが見つかりません' },
        { status: 404 }
      )
    }

    return NextResponse.json({ todo })
  } catch (error) {
    console.error('Todo API error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}

// TODO更新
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
    const { title, description, scheduledDate, estimatedMinutes, status, actualMinutes, completionRate } = updateTodoSchema.parse(body)

    const updateData: Record<string, string | number | null> = {}
    if (title !== undefined) updateData.title = title
    if (description !== undefined) updateData.description = description
    if (scheduledDate !== undefined) updateData.scheduled_date = scheduledDate
    if (estimatedMinutes !== undefined) updateData.estimated_minutes = estimatedMinutes
    if (status !== undefined) updateData.status = status
    if (actualMinutes !== undefined) updateData.actual_minutes = actualMinutes
    if (completionRate !== undefined) updateData.completion_rate = completionRate

    const { data: todo, error } = await supabase
      .from('todos')
      .update(updateData)
      .eq('id', params.id)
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

// TODO削除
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
      .from('todos')
      .delete()
      .eq('id', params.id)
      .eq('user_id', user.id)

    if (error) {
      console.error('Todo deletion error:', error)
      return NextResponse.json(
        { error: 'TODOの削除に失敗しました' },
        { status: 500 }
      )
    }

    return NextResponse.json({ message: 'TODOを削除しました' })
  } catch (error) {
    console.error('Todo deletion error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}