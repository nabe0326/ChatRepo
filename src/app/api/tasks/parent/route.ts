import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const createParentTaskSchema = z.object({
  title: z.string().min(1, 'タイトルを入力してください'),
  description: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
})

// 親タスク一覧取得
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status') || 'active'

    const { data: parentTasks, error } = await supabase
      .from('parent_tasks')
      .select(`
        *,
        child_tasks (
          id,
          title,
          status,
          progress_rate
        )
      `)
      .eq('user_id', user.id)
      .eq('status', status)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Parent tasks fetch error:', error)
      return NextResponse.json(
        { error: '親タスクの取得に失敗しました' },
        { status: 500 }
      )
    }

    // 進捗率を計算
    const tasksWithProgress = parentTasks.map(task => {
      const childTasks = task.child_tasks || []
      let averageProgress = 0
      
      if (childTasks.length > 0) {
        const totalProgress = childTasks.reduce((sum, child) => sum + child.progress_rate, 0)
        averageProgress = Math.round(totalProgress / childTasks.length)
      }

      return {
        ...task,
        progress_rate: averageProgress,
        child_count: childTasks.length,
      }
    })

    return NextResponse.json({
      tasks: tasksWithProgress,
      total: tasksWithProgress.length,
    })
  } catch (error) {
    console.error('Parent tasks API error:', error)
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました' },
      { status: 500 }
    )
  }
}

// 親タスク作成
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // 認証確認
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
    }

    const body = await request.json()
    const { title, description, startDate, endDate } = createParentTaskSchema.parse(body)

    const { data: parentTask, error } = await supabase
      .from('parent_tasks')
      .insert({
        user_id: user.id,
        title,
        description,
        start_date: startDate || null,
        end_date: endDate || null,
        status: 'active',
        progress_rate: 0,
      })
      .select()
      .single()

    if (error) {
      console.error('Parent task creation error:', error)
      return NextResponse.json(
        { error: '親タスクの作成に失敗しました' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      task: {
        ...parentTask,
        child_count: 0,
      },
    })
  } catch (error) {
    console.error('Parent task creation error:', error)
    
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