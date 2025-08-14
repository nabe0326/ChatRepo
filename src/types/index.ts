import { Database } from './database'

// Database types
export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
export type TablesInsert<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Insert']
export type TablesUpdate<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Update']

// Core entity types
export type User = Tables<'users'>
export type ParentTask = Tables<'parent_tasks'>
export type ChildTask = Tables<'child_tasks'>
export type Todo = Tables<'todos'>
export type DailyReport = Tables<'daily_reports'>
export type DailyReportTodo = Tables<'daily_report_todos'>
export type UrgentTask = Tables<'urgent_tasks'>
export type AIConversation = Tables<'ai_conversations'>
export type SlackNotification = Tables<'slack_notifications'>

// Extended types with relations
export type TodoWithTask = Todo & {
  child_task: ChildTask & {
    parent_task: ParentTask
  }
}

export type DailyReportWithDetails = DailyReport & {
  daily_report_todos: (DailyReportTodo & {
    todo: TodoWithTask
  })[]
  urgent_tasks: UrgentTask[]
}

// Form types
export type CreateParentTaskForm = {
  title: string
  description?: string
  startDate?: string
  endDate?: string
}

export type CreateChildTaskForm = {
  parentTaskId: string
  title: string
  description?: string
  startDate?: string
  endDate?: string
}

export type CreateTodoForm = {
  childTaskId: string
  title: string
  description?: string
  scheduledDate: string
  estimatedMinutes: number
}

export type CreateDailyReportForm = {
  reportDate: string
  moodScore?: number
  challenges?: string
  tomorrowPlan?: string
  todoUpdates: {
    todoId: string
    status: 'completed' | 'partial' | 'cancelled'
    actualMinutes: number
    completionRate: number
    notes?: string
  }[]
  urgentTasks: {
    title: string
    description?: string
    spentMinutes: number
    category: 'meeting' | 'support' | 'bug_fix' | 'other'
  }[]
}

// AI types
export type ChatMessage = {
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

export type AIChatRequest = {
  message: string
  context?: {
    reportDate?: string
    todos?: Todo[]
  }
  conversationType: 'report_creation' | 'todo_suggestion'
}

export type AIChatResponse = {
  reply: string
  suggestions?: {
    taskId?: string
    taskTitle?: string
    estimatedMinutes?: number
  }
  followUpQuestions?: string[]
}

export type AIAnalysisResponse = {
  summary: string
  tomorrowTodos: {
    todoId?: string
    title: string
    estimatedMinutes: number
    reason: string
    priority: 'high' | 'medium' | 'low'
  }[]
  insights: {
    productivityScore: number
    bottlenecks: string[]
    recommendations: string[]
  }
}

// Slack types
export type SlackConnectRequest = {
  code: string
}

export type SlackNotifyRequest = {
  type: 'reminder' | 'report_complete' | 'morning_brief'
  userId: string
  data?: any
}

// Tomorrow preparation types
export type TomorrowSuggestions = {
  carryOver: Todo[]
  recurring: Todo[]
  aiGenerated: {
    title: string
    estimatedMinutes: number
    reason: string
    childTaskId?: string
  }[]
}

export type TomorrowConfirmRequest = {
  todos: {
    id?: string
    childTaskId: string
    title: string
    estimatedMinutes: number
    sortOrder: number
  }[]
  urgentTaskConversions: {
    urgentTaskId: string
    childTaskId: string
    title: string
  }[]
}