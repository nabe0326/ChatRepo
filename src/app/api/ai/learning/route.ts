import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

interface WorkPattern {
  taskTitle: string
  category: string
  averageTime: number
  frequency: number
  recentUsage: Date
  timeEstimateAccuracy: number
}

interface LearningData {
  patterns: WorkPattern[]
  timeEstimationAccuracy: number
  mostFrequentCategories: string[]
  averageWorkDuration: number
  productivityTrends: {
    hour: number
    productivity: number
  }[]
}

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { session } } = await supabase.auth.getSession()

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const days = parseInt(searchParams.get('days') || '30')

    // Get user's work history for the specified period
    const startDate = new Date()
    startDate.setDate(startDate.getDate() - days)

    const { data: workHistory } = await supabase
      .from('daily_report_todos')
      .select(`
        *,
        todos:todo_id (
          title,
          description,
          estimated_minutes,
          child_task_id
        ),
        daily_reports:daily_report_id (
          report_date,
          created_at
        )
      `)
      .gte('created_at', startDate.toISOString())
      .eq('todos.user_id', session.user.id)
      .order('created_at', { ascending: false })

    // Get urgent tasks (突発タスク) history
    const { data: urgentHistory } = await supabase
      .from('urgent_tasks')
      .select(`
        *,
        daily_reports:daily_report_id (
          report_date,
          created_at
        )
      `)
      .gte('created_at', startDate.toISOString())
      .eq('user_id', session.user.id)
      .order('created_at', { ascending: false })

    // Analyze patterns
    const learningData = analyzeLearningData(workHistory || [], urgentHistory || [])

    return NextResponse.json({
      success: true,
      data: learningData,
      period: `${days} days`,
      totalRecords: (workHistory?.length || 0) + (urgentHistory?.length || 0)
    })
  } catch (error: any) {
    console.error('Learning analysis error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to analyze learning data' },
      { status: 500 }
    )
  }
}

function analyzeLearningData(workHistory: any[], urgentHistory: any[]): LearningData {
  const patterns: Record<string, WorkPattern> = {}
  const categoryStats: Record<string, number> = {}
  const timeAccuracyData: { estimated: number; actual: number }[] = []
  const hourlyProductivity: Record<number, { total: number; count: number }> = {}

  // Analyze regular work tasks
  workHistory.forEach(record => {
    const task = record.todos
    if (!task) return

    const key = task.title.toLowerCase().trim()
    const category = extractCategoryFromTask(task, record)
    const estimatedTime = task.estimated_minutes || 0
    const actualTime = record.actual_minutes || 0

    // Update pattern data
    if (!patterns[key]) {
      patterns[key] = {
        taskTitle: task.title,
        category,
        averageTime: actualTime,
        frequency: 1,
        recentUsage: new Date(record.created_at),
        timeEstimateAccuracy: calculateAccuracy(estimatedTime, actualTime)
      }
    } else {
      const pattern = patterns[key]
      pattern.frequency += 1
      pattern.averageTime = (pattern.averageTime * (pattern.frequency - 1) + actualTime) / pattern.frequency
      pattern.recentUsage = new Date(Math.max(pattern.recentUsage.getTime(), new Date(record.created_at).getTime()))
      pattern.timeEstimateAccuracy = (pattern.timeEstimateAccuracy + calculateAccuracy(estimatedTime, actualTime)) / 2
    }

    // Category statistics
    categoryStats[category] = (categoryStats[category] || 0) + 1

    // Time estimation accuracy
    if (estimatedTime > 0) {
      timeAccuracyData.push({ estimated: estimatedTime, actual: actualTime })
    }

    // Hourly productivity analysis
    const hour = new Date(record.created_at).getHours()
    if (!hourlyProductivity[hour]) {
      hourlyProductivity[hour] = { total: 0, count: 0 }
    }
    hourlyProductivity[hour].total += (record.completion_rate || 100)
    hourlyProductivity[hour].count += 1
  })

  // Analyze urgent tasks
  urgentHistory.forEach(record => {
    const key = record.title.toLowerCase().trim()
    const category = record.category || 'urgent'
    const actualTime = record.spent_minutes || 0

    if (!patterns[key]) {
      patterns[key] = {
        taskTitle: record.title,
        category,
        averageTime: actualTime,
        frequency: 1,
        recentUsage: new Date(record.created_at),
        timeEstimateAccuracy: 0 // No estimation for urgent tasks
      }
    } else {
      const pattern = patterns[key]
      pattern.frequency += 1
      pattern.averageTime = (pattern.averageTime * (pattern.frequency - 1) + actualTime) / pattern.frequency
      pattern.recentUsage = new Date(Math.max(pattern.recentUsage.getTime(), new Date(record.created_at).getTime()))
    }

    categoryStats[category] = (categoryStats[category] || 0) + 1
  })

  // Calculate overall time estimation accuracy
  const overallAccuracy = timeAccuracyData.length > 0 
    ? timeAccuracyData.reduce((sum, data) => sum + calculateAccuracy(data.estimated, data.actual), 0) / timeAccuracyData.length
    : 0

  // Sort patterns by frequency and recency
  const sortedPatterns = Object.values(patterns)
    .sort((a, b) => {
      const scoreA = a.frequency * 0.7 + (1 / ((Date.now() - a.recentUsage.getTime()) / (1000 * 60 * 60 * 24))) * 0.3
      const scoreB = b.frequency * 0.7 + (1 / ((Date.now() - b.recentUsage.getTime()) / (1000 * 60 * 60 * 24))) * 0.3
      return scoreB - scoreA
    })
    .slice(0, 20) // Top 20 patterns

  // Most frequent categories
  const mostFrequentCategories = Object.entries(categoryStats)
    .sort(([,a], [,b]) => b - a)
    .slice(0, 5)
    .map(([category]) => category)

  // Average work duration
  const averageWorkDuration = workHistory.length > 0
    ? workHistory.reduce((sum, record) => sum + (record.actual_minutes || 0), 0) / workHistory.length
    : 0

  // Productivity trends by hour
  const productivityTrends = Object.entries(hourlyProductivity)
    .map(([hour, data]) => ({
      hour: parseInt(hour),
      productivity: data.total / data.count
    }))
    .sort((a, b) => a.hour - b.hour)

  return {
    patterns: sortedPatterns,
    timeEstimationAccuracy: overallAccuracy,
    mostFrequentCategories,
    averageWorkDuration,
    productivityTrends
  }
}

function extractCategoryFromTask(task: any, record: any): string {
  // Try to determine category from task context
  const title = (task.title || '').toLowerCase()
  const description = (task.description || '').toLowerCase()
  
  if (title.includes('api') || title.includes('実装') || title.includes('開発')) {
    return 'development'
  } else if (title.includes('会議') || title.includes('ミーティング')) {
    return 'meeting'
  } else if (title.includes('レビュー') || title.includes('確認')) {
    return 'review'
  } else if (title.includes('バグ') || title.includes('修正')) {
    return 'bug_fix'
  } else if (title.includes('テスト')) {
    return 'testing'
  } else if (title.includes('設計') || title.includes('計画')) {
    return 'planning'
  } else {
    return 'other'
  }
}

function calculateAccuracy(estimated: number, actual: number): number {
  if (estimated === 0 || actual === 0) return 0
  const ratio = Math.min(estimated, actual) / Math.max(estimated, actual)
  return ratio * 100 // Percentage accuracy
}