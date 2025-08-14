import { NextRequest, NextResponse } from 'next/server'
import { parseUserInput, retryWithBackoff } from '@/lib/openai/client'
import { createClient } from '@/lib/supabase/server'

interface ParseInputRequest {
  input: string
  availableTasks?: {
    parentTasks: Array<{ id: string; title: string }>
    childTasks: Array<{ id: string; title: string; parent_task_id: string }>
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { session } } = await supabase.auth.getSession()

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body: ParseInputRequest = await request.json()
    const { input, availableTasks } = body

    if (!input) {
      return NextResponse.json(
        { error: 'Input is required' },
        { status: 400 }
      )
    }

    // Get available tasks if not provided
    let tasks = availableTasks
    if (!tasks) {
      const [parentTasksResult, childTasksResult] = await Promise.all([
        supabase
          .from('parent_tasks')
          .select('id, title')
          .eq('user_id', session.user.id)
          .eq('status', 'active'),
        supabase
          .from('child_tasks')
          .select('id, title, parent_task_id')
          .in('parent_task_id', 
            (await supabase
              .from('parent_tasks')
              .select('id')
              .eq('user_id', session.user.id)
              .eq('status', 'active')
            ).data?.map(p => p.id) || []
          )
      ])

      tasks = {
        parentTasks: parentTasksResult.data || [],
        childTasks: childTasksResult.data || []
      }
    }

    // Get user's work history for better context
    const { data: userHistory } = await supabase
      .from('daily_report_todos')
      .select(`
        todos:todo_id (
          title,
          description
        )
      `)
      .eq('todos.user_id', session.user.id)
      .limit(20)

    const historyContext = userHistory?.map(item => ({
      title: item.todos?.title || '',
      category: 'recent_work'
    })) || []

    // Parse user input with AI
    const parsedData = await retryWithBackoff(async () => {
      return parseUserInput(input, {
        availableTasks: tasks!,
        userHistory: historyContext
      })
    })

    return NextResponse.json({
      parsedData,
      success: true
    })
  } catch (error: any) {
    console.error('Parse input error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to parse input' },
      { status: 500 }
    )
  }
}