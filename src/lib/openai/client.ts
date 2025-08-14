import OpenAI from 'openai'

if (!process.env.OPENAI_API_KEY) {
  throw new Error('OPENAI_API_KEY environment variable is required')
}

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

export const AI_CONFIG = {
  model: 'gpt-4o-mini',
  maxTokens: 2000,
  temperature: 0.7,
  timeout: 30000, // 30 seconds
} as const

export type ConversationType = 'report_creation' | 'todo_suggestion' | 'task_matching'

export interface AIResponse {
  content: string
  suggestions?: TaskSuggestion[]
  followUpQuestions?: string[]
  confidence?: number
}

export interface TaskSuggestion {
  taskId?: string
  taskTitle: string
  estimatedMinutes?: number
  reason?: string
  priority?: 'high' | 'medium' | 'low'
}

export interface ParsedTaskData {
  taskId?: string
  taskTitle: string
  description: string
  estimatedMinutes?: number
  category?: string
  confidence?: number
  clarificationNeeded?: string
}

export async function generateChatResponse(
  messages: { role: 'user' | 'assistant' | 'system'; content: string }[],
  options?: {
    temperature?: number
    maxTokens?: number
  }
): Promise<string> {
  // 開発用モック（OpenAI APIクォータ制限のため）
  if (process.env.NODE_ENV === 'development' && process.env.USE_MOCK_AI === 'true') {
    await new Promise(resolve => setTimeout(resolve, 1000)) // APIっぽい遅延
    
    const userMessage = messages[messages.length - 1]?.content || ''
    const systemMessage = messages.find(m => m.role === 'system')?.content || ''
    
    // ガイド付き入力用のモック応答
    if (systemMessage.includes('日報作成支援AI') && systemMessage.includes('JSON形式')) {
      return generateGuidedMockResponse(userMessage, systemMessage)
    }
    
    // 一般的なチャット用のモック応答
    if (userMessage.includes('API') || userMessage.includes('実装')) {
      return 'お疲れ様でした！それは開発作業ですね。どのような機能を実装されましたか？具体的に教えてください。作業時間はどれくらいかかりましたか？'
    } else if (userMessage.includes('会議') || userMessage.includes('ミーティング')) {
      return 'ミーティングお疲れ様でした！どのようなミーティングでしたか？重要な決定事項や課題があれば教えてください。'
    } else {
      return `「${userMessage}」について詳しく教えてください。作業時間や成果物、困ったことがあれば教えてください。`
    }
  }

  try {
    const completion = await openai.chat.completions.create({
      model: AI_CONFIG.model,
      messages,
      temperature: options?.temperature ?? AI_CONFIG.temperature,
      max_tokens: options?.maxTokens ?? AI_CONFIG.maxTokens,
    })

    return completion.choices[0]?.message?.content || ''
  } catch (error: any) {
    console.error('OpenAI API error:', error)
    
    // Rate limit error
    if (error.status === 429) {
      throw new Error('AI service is temporarily busy. Please try again in a few moments.')
    }
    
    // Invalid API key
    if (error.status === 401) {
      throw new Error('AI service configuration error')
    }
    
    // Context length exceeded
    if (error.status === 400 && error.message?.includes('context_length_exceeded')) {
      throw new Error('Message too long. Please try with a shorter input.')
    }
    
    // Generic error
    throw new Error('AI service is currently unavailable')
  }
}

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  initialDelay: number = 1000
): Promise<T> {
  let lastError: any
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn()
    } catch (error: any) {
      lastError = error
      
      // Don't retry on client errors (400s)
      if (error.status >= 400 && error.status < 500 && error.status !== 429) {
        throw error
      }
      
      // Don't retry on the last attempt
      if (i === maxRetries - 1) {
        throw error
      }
      
      // Wait before retrying
      const delay = initialDelay * Math.pow(2, i)
      await new Promise(resolve => setTimeout(resolve, delay))
    }
  }
  
  throw lastError
}

export async function parseUserInput(
  input: string,
  context: {
    availableTasks: {
      parentTasks: Array<{ id: string; title: string }>
      childTasks: Array<{ id: string; title: string; parent_task_id: string }>
    }
    userHistory?: Array<{ title: string; category: string }>
  }
) {
  const systemPrompt = `
あなたは日報作成支援AIです。ユーザーの作業内容入力を解析し、既存のタスクとマッチングしてください。

利用可能な親タスク:
${context.availableTasks.parentTasks.map(t => `- ${t.title} (ID: ${t.id})`).join('\n')}

利用可能な子タスク:
${context.availableTasks.childTasks.map(t => `- ${t.title} (ID: ${t.id}, 親: ${t.parent_task_id})`).join('\n')}

以下のJSON形式で応答してください:
{
  "taskId": "既存タスクのID (該当する場合)",
  "taskTitle": "作業内容のタイトル",
  "description": "詳細説明",
  "estimatedMinutes": "推定作業時間(分)",
  "category": "作業カテゴリ (development, meeting, review, bug_fix, other)",
  "confidence": "0-1の信頼度",
  "clarificationNeeded": "追加確認が必要な場合の質問"
}
`

  const messages = [
    { role: 'system' as const, content: systemPrompt },
    { role: 'user' as const, content: input }
  ]

  const response = await generateChatResponse(messages, { temperature: 0.3 })
  
  try {
    return JSON.parse(response)
  } catch {
    return {
      taskId: null,
      taskTitle: input,
      description: '',
      estimatedMinutes: 60,
      category: 'other',
      confidence: 0.5,
      clarificationNeeded: 'Could you provide more details about this task?'
    }
  }
}

export async function generateTomorrowTodos(context: {
  todayTodos: Array<{
    id: string
    title: string
    status: string
    completion_rate: number
    estimated_minutes: number
    actual_minutes?: number
  }>
  challenges?: string
  userHistory?: Array<{ title: string; frequency: number }>
}) {
  const systemPrompt = `
あなたは日報分析AIです。今日の作業状況を分析し、明日のTODOを提案してください。

分析基準:
1. 未完了・部分完了のタスクの継続
2. 課題の解決に必要なタスク
3. 定期的な作業の継続
4. 生産性向上のための提案

以下のJSON形式で応答してください:
{
  "summary": "今日の作業の総評",
  "tomorrowTodos": [
    {
      "title": "TODO名",
      "estimatedMinutes": 60,
      "reason": "提案理由",
      "priority": "high|medium|low",
      "todoId": "継続の場合は既存TODO ID"
    }
  ],
  "insights": {
    "productivityScore": 80,
    "bottlenecks": ["課題1", "課題2"],
    "recommendations": ["改善提案1", "改善提案2"]
  }
}
`

  const userMessage = `
今日のTODO状況:
${context.todayTodos.map(todo => 
  `- ${todo.title}: ${todo.status} (${todo.completion_rate}% 完了, 予定: ${todo.estimated_minutes}分, 実績: ${todo.actual_minutes || 0}分)`
).join('\n')}

${context.challenges ? `課題・困ったこと: ${context.challenges}` : ''}
`

  const messages = [
    { role: 'system' as const, content: systemPrompt },
    { role: 'user' as const, content: userMessage }
  ]

  const response = await generateChatResponse(messages, { temperature: 0.7 })
  
  try {
    return JSON.parse(response)
  } catch {
    return {
      summary: 'Unable to analyze today\'s work',
      tomorrowTodos: [],
      insights: {
        productivityScore: 50,
        bottlenecks: [],
        recommendations: []
      }
    }
  }
}

function generateGuidedMockResponse(userMessage: string, systemMessage: string): string {
  // システムメッセージからステップIDを推測
  const stepId = extractStepId(systemMessage, userMessage)
  
  console.log('Guided mock response - stepId:', stepId, 'userMessage:', userMessage)
  
  switch (stepId) {
    case 'work_overview':
      return generateWorkOverviewMockResponse(userMessage)
    
    case 'time_detail':
      return generateTimeDetailMockResponse(userMessage)
    
    case 'task_identification':
      return generateTaskIdentificationMockResponse(userMessage)
    
    default:
      return generateDefaultGuidedMockResponse(userMessage)
  }
}

function extractStepId(systemMessage: string, userMessage: string): string {
  if (systemMessage.includes('作業概要の聞き取り')) return 'work_overview'
  if (systemMessage.includes('時間の詳細確認')) return 'time_detail'
  if (systemMessage.includes('タスク/プロジェクトの特定')) return 'task_identification'
  if (systemMessage.includes('複数作業の分割')) return 'work_breakdown'
  return 'work_overview'
}

function generateWorkOverviewMockResponse(userMessage: string): string {
  const taskTitle = extractTaskTitle(userMessage)
  const timeEstimate = extractTimeEstimate(userMessage)
  
  // 時間が明確に含まれている場合は次のステップをスキップ
  const hasTimeInfo = /(\d+)\s*[時分]|(\d+)\s*(hour|minute)/.test(userMessage)
  
  const mockResponse = {
    extractedData: {
      taskTitle: taskTitle,
      description: userMessage,
      estimatedMinutes: timeEstimate,
      actualMinutes: timeEstimate,
      category: extractCategory(userMessage),
      completionRate: 100,
      isUrgent: false
    },
    nextSteps: hasTimeInfo ? [] : [
      {
        id: 'time_detail',
        question: `「${taskTitle}」の作業について、もう少し詳しく教えてください。\n実際に何時間（何分）くらいかかりましたか？`,
        type: 'text'
      }
    ]
  }
  
  return JSON.stringify(mockResponse, null, 2)
}

function generateTimeDetailMockResponse(userMessage: string): string {
  const timeMinutes = extractTimeEstimate(userMessage)
  
  const mockResponse = {
    extractedData: {
      actualMinutes: timeMinutes,
      completionRate: 100
    },
    nextSteps: []
  }
  
  return JSON.stringify(mockResponse, null, 2)
}

function generateTaskIdentificationMockResponse(userMessage: string): string {
  const mockResponse = {
    extractedData: {
      taskTitle: extractTaskTitle(userMessage),
      description: userMessage,
      category: extractCategory(userMessage)
    },
    nextSteps: []
  }
  
  return JSON.stringify(mockResponse, null, 2)
}

function generateDefaultGuidedMockResponse(userMessage: string): string {
  const mockResponse = {
    extractedData: {
      taskTitle: extractTaskTitle(userMessage),
      description: userMessage,
      estimatedMinutes: extractTimeEstimate(userMessage),
      actualMinutes: extractTimeEstimate(userMessage),
      category: extractCategory(userMessage),
      completionRate: 100,
      isUrgent: false
    },
    nextSteps: []
  }
  
  return JSON.stringify(mockResponse, null, 2)
}

function extractTaskTitle(userMessage: string): string {
  // より具体的なキーワード抽出
  const message = userMessage.toLowerCase()
  
  if (message.includes('api') && message.includes('開発')) {
    return 'API開発作業'
  } else if (message.includes('api') || message.includes('実装')) {
    return 'API実装作業'
  } else if (message.includes('会議') || message.includes('ミーティング')) {
    return 'チーム会議'
  } else if (message.includes('レビュー') || message.includes('確認')) {
    return 'コードレビュー'
  } else if (message.includes('バグ') || message.includes('修正')) {
    return 'バグ修正作業'
  } else if (message.includes('テスト')) {
    return 'テスト作業'
  } else if (message.includes('設計') || message.includes('企画')) {
    return '設計・企画作業'
  } else {
    // より自然なタイトル生成
    const words = userMessage.split(/[。、\s]+/).filter(w => w.length > 0)
    if (words.length > 0) {
      return words[0].slice(0, 20) + (words[0].length > 20 ? '...' : '')
    }
    return '作業内容'
  }
}

function extractTimeEstimate(userMessage: string): number {
  // より柔軟な時間表現を抽出
  const timePatterns = [
    /(\d+)\s*時間/,
    /(\d+)\s*[時]/, 
    /(\d+)\s*分/,
    /(\d+)\s*hour/,
    /(\d+)\s*minute/,
    /(\d+)h/,
    /(\d+)m/
  ]
  
  for (const pattern of timePatterns) {
    const match = userMessage.match(pattern)
    if (match) {
      const value = parseInt(match[1])
      // 時間単位の場合は分に変換
      if (pattern.source.includes('時') || pattern.source.includes('hour') || pattern.source.includes('h')) {
        return value * 60
      }
      return value
    }
  }
  
  // キーワードベースの推定
  const message = userMessage.toLowerCase()
  if (message.includes('簡単') || message.includes('少し')) {
    return 30
  } else if (message.includes('長時間') || message.includes('一日')) {
    return 480 // 8時間
  } else if (message.includes('午前') || message.includes('午後')) {
    return 240 // 4時間
  }
  
  // デフォルト値
  return 120
}

function extractCategory(userMessage: string): string {
  if (userMessage.includes('API') || userMessage.includes('実装') || userMessage.includes('開発')) {
    return 'development'
  } else if (userMessage.includes('会議') || userMessage.includes('ミーティング')) {
    return 'meeting'
  } else if (userMessage.includes('レビュー') || userMessage.includes('確認')) {
    return 'review'
  } else if (userMessage.includes('バグ') || userMessage.includes('修正')) {
    return 'bug_fix'
  } else {
    return 'other'
  }
}