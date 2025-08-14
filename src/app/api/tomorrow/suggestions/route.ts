import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { session } } = await supabase.auth.getSession()

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const url = new URL(request.url)
    const date = url.searchParams.get('date') || new Date().toISOString().split('T')[0]

    // Get today's report to analyze for tomorrow's suggestions
    const { data: todayReport } = await supabase
      .from('daily_reports')
      .select('*')
      .eq('user_id', session.user.id)
      .eq('report_date', date)
      .single()

    if (!todayReport) {
      return NextResponse.json({ error: 'No report found for today' }, { status: 404 })
    }

    // Get carry-over TODOs (incomplete or partially complete)
    const { data: carryOverData } = await supabase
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
      .eq('daily_report_id', todayReport.id)
      .lt('completion_rate', 100)

    const carryOver = carryOverData?.map(item => ({
      id: item.todos?.id,
      title: item.todos?.title,
      estimatedMinutes: Math.ceil((item.todos?.estimated_minutes || 60) * (100 - item.completion_rate) / 100),
      reason: `前日からの継続 (${item.completion_rate}% 完了済み)`,
      priority: item.completion_rate < 50 ? 'high' : 'medium',
      source: 'carryover',
      childTaskId: item.todos?.child_task_id,
      parentTask: item.todos?.child_tasks?.parent_tasks?.title,
      childTask: item.todos?.child_tasks?.title
    })) || []

    // Get recurring tasks (tasks that appear frequently in history)
    const { data: recurringData } = await supabase
      .rpc('get_recurring_todos', {
        user_id: session.user.id,
        days_back: 30,
        min_frequency: 3
      })

    const recurring = recurringData?.map((item: any) => ({
      title: item.title,
      estimatedMinutes: item.avg_minutes || 60,
      reason: `定期的なタスク (過去${item.frequency}回実施)`,
      priority: 'medium',
      source: 'recurring',
      childTaskId: item.child_task_id,
      frequency: item.frequency
    })) || []

    // Get AI-generated suggestions (call the analyze API)
    let aiGenerated = []
    try {
      const analyzeResponse = await fetch(`${process.env.NEXT_PUBLIC_SITE_URL}/api/ai/analyze-report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': request.headers.get('cookie') || ''
        },
        body: JSON.stringify({ reportId: todayReport.id })
      })

      if (analyzeResponse.ok) {
        const analysisData = await analyzeResponse.json()
        aiGenerated = analysisData.tomorrowTodos?.filter((todo: any) => 
          todo.source === 'ai_generated'
        ).map((todo: any) => ({
          title: todo.title,
          estimatedMinutes: todo.estimatedMinutes || 60,
          reason: todo.reason,
          priority: todo.priority || 'medium',
          source: 'ai_generated'
        })) || []
      }
    } catch (error) {
      console.error('Failed to get AI suggestions:', error)
    }

    // Get urgent tasks that might need to be converted to regular tasks
    const { data: urgentTasks } = await supabase
      .from('urgent_tasks')
      .select('*')
      .eq('daily_report_id', todayReport.id)
      .is('converted_to_task_id', null)

    const urgentTasksForReview = urgentTasks?.map(task => ({
      id: task.id,
      title: task.title,
      description: task.description,
      spentMinutes: task.spent_minutes,
      category: task.category,
      reason: '突発対応から正式タスクへの変換を検討'
    })) || []

    // Calculate total time and warnings
    const totalPlannedMinutes = [
      ...carryOver,
      ...recurring,
      ...aiGenerated
    ].reduce((sum, todo) => sum + (todo.estimatedMinutes || 0), 0)

    const warnings = []
    if (totalPlannedMinutes > 480) { // More than 8 hours
      warnings.push('計画されたタスクが8時間を超えています。優先度を見直してください。')
    }
    if (totalPlannedMinutes < 240) { // Less than 4 hours
      warnings.push('計画されたタスクが少なすぎます。追加のタスクを検討してください。')
    }
    if (carryOver.length > 5) {
      warnings.push('未完了タスクが多すぎます。時間の見積もりを見直してください。')
    }

    return NextResponse.json({
      suggestions: {
        carryOver,
        recurring,
        aiGenerated
      },
      urgentTasksForReview,
      totalMinutes: totalPlannedMinutes,
      warnings,
      insights: {
        carryOverCount: carryOver.length,
        recurringCount: recurring.length,
        aiGeneratedCount: aiGenerated.length,
        urgentTaskCount: urgentTasksForReview.length
      }
    })
  } catch (error: any) {
    console.error('Tomorrow suggestions error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get tomorrow suggestions' },
      { status: 500 }
    )
  }
}