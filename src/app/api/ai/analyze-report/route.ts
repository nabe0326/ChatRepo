import { NextRequest, NextResponse } from 'next/server'
import { generateTomorrowTodos, retryWithBackoff } from '@/lib/openai/client'
import { createClient } from '@/lib/supabase/server'

interface AnalyzeReportRequest {
  reportId?: string
  reportDate?: string
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { session } } = await supabase.auth.getSession()

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body: AnalyzeReportRequest = await request.json()
    const { reportId, reportDate } = body

    if (!reportId && !reportDate) {
      return NextResponse.json(
        { error: 'Report ID or date is required' },
        { status: 400 }
      )
    }

    // Get report data
    let report
    if (reportId) {
      const { data, error } = await supabase
        .from('daily_reports')
        .select('*')
        .eq('id', reportId)
        .eq('user_id', session.user.id)
        .single()
      
      if (error || !data) {
        return NextResponse.json({ error: 'Report not found' }, { status: 404 })
      }
      report = data
    } else {
      const { data, error } = await supabase
        .from('daily_reports')
        .select('*')
        .eq('report_date', reportDate)
        .eq('user_id', session.user.id)
        .single()
      
      if (error || !data) {
        return NextResponse.json({ error: 'Report not found' }, { status: 404 })
      }
      report = data
    }

    // Get TODO data for the report
    const { data: todoData } = await supabase
      .from('daily_report_todos')
      .select(`
        *,
        todos:todo_id (
          id,
          title,
          description,
          estimated_minutes,
          child_task_id,
          child_tasks:child_task_id (
            title,
            parent_task_id,
            parent_tasks:parent_task_id (
              title
            )
          )
        )
      `)
      .eq('daily_report_id', report.id)

    // Get urgent tasks
    const { data: urgentTasks } = await supabase
      .from('urgent_tasks')
      .select('*')
      .eq('daily_report_id', report.id)

    // Prepare data for AI analysis
    const todayTodos = todoData?.map(item => ({
      id: item.todos?.id || '',
      title: item.todos?.title || '',
      status: item.status,
      completion_rate: item.completion_rate,
      estimated_minutes: item.todos?.estimated_minutes || 0,
      actual_minutes: item.actual_minutes,
      parent_task: item.todos?.child_tasks?.parent_tasks?.title || '',
      child_task: item.todos?.child_tasks?.title || ''
    })) || []

    // Get user's work history for context
    const { data: historyData } = await supabase
      .from('daily_report_todos')
      .select(`
        todos:todo_id (
          title
        )
      `)
      .eq('todos.user_id', session.user.id)
      .limit(50)

    const userHistory = historyData?.reduce((acc, item) => {
      const title = item.todos?.title
      if (title) {
        acc[title] = (acc[title] || 0) + 1
      }
      return acc
    }, {} as Record<string, number>)

    const historyArray = Object.entries(userHistory || {}).map(([title, frequency]) => ({
      title,
      frequency
    }))

    // Generate AI analysis
    const analysis = await retryWithBackoff(async () => {
      return generateTomorrowTodos({
        todayTodos,
        challenges: report.challenges,
        userHistory: historyArray
      })
    })

    // Get incomplete todos that should be carried over
    const incompleteTodos = todayTodos.filter(todo => 
      todo.status !== 'completed' && todo.completion_rate < 100
    )

    // Enhance AI suggestions with context
    const enhancedSuggestions = analysis.tomorrowTodos.map((suggestion: any) => ({
      ...suggestion,
      source: suggestion.todoId ? 'carryover' : 'ai_generated',
      context: suggestion.todoId ? 'incomplete_task' : 'new_suggestion'
    }))

    return NextResponse.json({
      summary: analysis.summary,
      tomorrowTodos: enhancedSuggestions,
      insights: analysis.insights,
      carryOverTodos: incompleteTodos,
      urgentTasksToReview: urgentTasks || [],
      success: true
    })
  } catch (error: any) {
    console.error('Analyze report error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to analyze report' },
      { status: 500 }
    )
  }
}