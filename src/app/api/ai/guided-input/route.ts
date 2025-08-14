import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateChatResponse, retryWithBackoff } from '@/lib/openai/client'

interface StepData {
  id: string
  question: string
  type: 'text' | 'choice' | 'number' | 'confirmation'
  choices?: string[]
  answer?: string
  completed: boolean
  extractedData?: any
}

interface GuidedInputRequest {
  stepId: string
  answer: string
  previousSteps: StepData[]
  availableTasks?: Array<{ id: string; title: string; parent?: string }>
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { session } } = await supabase.auth.getSession()

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body: GuidedInputRequest = await request.json()
    const { stepId, answer, previousSteps, availableTasks } = body

    console.log('Guided input API called:', { stepId, answer })

    // Get user's learning data for better context
    const learningData = await getUserLearningData(supabase, session.user.id)
    
    // Build context from previous steps
    const context = buildContextFromSteps(previousSteps, availableTasks, learningData)
    
    // Generate system prompt based on current step
    const systemPrompt = generateStepPrompt(stepId, context)
    
    // Create messages for AI
    const messages = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: answer }
    ]

    // Get AI response
    const aiResponse = await retryWithBackoff(async () => {
      return generateChatResponse(messages, {
        temperature: 0.3,
        maxTokens: 1000
      })
    })

    console.log('AI response:', aiResponse)

    // Parse AI response as JSON
    const parsedResponse = parseGuidedResponse(aiResponse, stepId)
    
    console.log('Parsed response:', parsedResponse)

    return NextResponse.json(parsedResponse)
  } catch (error: any) {
    console.error('Guided input error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to process guided input' },
      { status: 500 }
    )
  }
}

function buildContextFromSteps(
  previousSteps: StepData[], 
  availableTasks?: Array<{ id: string; title: string; parent?: string }>,
  learningData?: any
): string {
  let context = ''
  
  if (availableTasks && availableTasks.length > 0) {
    context += '利用可能なタスク:\n'
    availableTasks.forEach(task => {
      context += `- ${task.title} (ID: ${task.id})${task.parent ? ` [${task.parent}]` : ''}\n`
    })
    context += '\n'
  }

  if (learningData && learningData.patterns) {
    context += 'ユーザーの作業パターン（頻度順）:\n'
    learningData.patterns.slice(0, 10).forEach((pattern: any) => {
      context += `- ${pattern.taskTitle}: ${pattern.category} (平均${pattern.averageTime}分, 頻度${pattern.frequency}回)\n`
    })
    context += '\n'
    
    if (learningData.mostFrequentCategories) {
      context += `よく使うカテゴリ: ${learningData.mostFrequentCategories.join(', ')}\n`
    }
    
    if (learningData.averageWorkDuration > 0) {
      context += `平均作業時間: ${Math.round(learningData.averageWorkDuration)}分\n`
    }
    
    context += '\n'
  }

  if (previousSteps.length > 0) {
    context += '前のステップでの回答:\n'
    previousSteps.forEach(step => {
      if (step.answer) {
        context += `${step.id}: ${step.answer}\n`
      }
    })
  }

  return context
}

async function getUserLearningData(supabase: any, userId: string) {
  try {
    // Get recent learning data (last 30 days)
    const startDate = new Date()
    startDate.setDate(startDate.getDate() - 30)

    const { data: workHistory } = await supabase
      .from('daily_report_todos')
      .select(`
        *,
        todos:todo_id (
          title,
          estimated_minutes
        )
      `)
      .gte('created_at', startDate.toISOString())
      .eq('todos.user_id', userId)
      .limit(50)

    const { data: urgentHistory } = await supabase
      .from('urgent_tasks')
      .select('*')
      .gte('created_at', startDate.toISOString())
      .eq('user_id', userId)
      .limit(20)

    // Simple pattern analysis
    const patterns: Record<string, any> = {}
    const categories: Record<string, number> = {}

    // Analyze work history
    workHistory?.forEach((record: any) => {
      const task = record.todos
      if (!task) return

      const key = task.title.toLowerCase().trim()
      const category = extractCategoryFromTitle(task.title)
      
      if (!patterns[key]) {
        patterns[key] = {
          taskTitle: task.title,
          category,
          averageTime: record.actual_minutes || 0,
          frequency: 1
        }
      } else {
        patterns[key].frequency += 1
        patterns[key].averageTime = (patterns[key].averageTime * (patterns[key].frequency - 1) + (record.actual_minutes || 0)) / patterns[key].frequency
      }

      categories[category] = (categories[category] || 0) + 1
    })

    // Analyze urgent history
    urgentHistory?.forEach((record: any) => {
      const key = record.title.toLowerCase().trim()
      const category = record.category || 'urgent'
      
      if (!patterns[key]) {
        patterns[key] = {
          taskTitle: record.title,
          category,
          averageTime: record.spent_minutes || 0,
          frequency: 1
        }
      } else {
        patterns[key].frequency += 1
        patterns[key].averageTime = (patterns[key].averageTime * (patterns[key].frequency - 1) + (record.spent_minutes || 0)) / patterns[key].frequency
      }

      categories[category] = (categories[category] || 0) + 1
    })

    // Sort patterns by frequency
    const sortedPatterns = Object.values(patterns)
      .sort((a: any, b: any) => b.frequency - a.frequency)

    // Most frequent categories
    const mostFrequentCategories = Object.entries(categories)
      .sort(([,a], [,b]) => (b as number) - (a as number))
      .slice(0, 5)
      .map(([category]) => category)

    // Average work duration
    const averageWorkDuration = workHistory?.length > 0
      ? workHistory.reduce((sum: number, record: any) => sum + (record.actual_minutes || 0), 0) / workHistory.length
      : 0

    return {
      patterns: sortedPatterns,
      mostFrequentCategories,
      averageWorkDuration
    }
  } catch (error) {
    console.error('Failed to get learning data:', error)
    return null
  }
}

function extractCategoryFromTitle(title: string): string {
  const titleLower = title.toLowerCase()
  
  if (titleLower.includes('api') || titleLower.includes('実装') || titleLower.includes('開発')) {
    return 'development'
  } else if (titleLower.includes('会議') || titleLower.includes('ミーティング')) {
    return 'meeting'
  } else if (titleLower.includes('レビュー') || titleLower.includes('確認')) {
    return 'review'
  } else if (titleLower.includes('バグ') || titleLower.includes('修正')) {
    return 'bug_fix'
  } else if (titleLower.includes('テスト')) {
    return 'testing'
  } else {
    return 'other'
  }
}

function generateStepPrompt(stepId: string, context: string): string {
  const basePrompt = `あなたは日報作成支援AIです。ユーザーの作業内容を聞き取り、構造化されたデータとして抽出してください。

${context}

重要: 必ずJSON形式で応答してください。自然言語での説明は一切含めないでください。

応答形式：
{
  "extractedData": {
    "taskTitle": "作業内容のタイトル",
    "description": "ユーザーの回答をそのまま",
    "estimatedMinutes": 推定時間（分）,
    "actualMinutes": 実際の時間（分）,
    "category": "カテゴリ",
    "completionRate": 完了率（0-100）,
    "taskId": "既存タスクID（該当する場合）",
    "isUrgent": 緊急度（true/false）
  },
  "nextSteps": [
    {
      "id": "次のステップID",
      "question": "次の質問内容",
      "type": "text|choice|number|confirmation",
      "choices": ["選択肢"] 
    }
  ]
}
`

  switch (stepId) {
    case 'work_overview':
      return basePrompt + `
現在のステップ: 作業概要の聞き取り

ユーザーの回答から以下を抽出・推測してください：
- 作業内容（taskTitle）
- 詳細説明（description）
- 大まかな時間推定（estimatedMinutes）
- カテゴリ分類（implementation, meeting, review, bug_fix, other）
- 既存タスクとの関連性（taskId）

次のステップとして以下から選択：
1. 時間の詳細確認が必要 → time_detail
2. プロジェクト/タスクの特定が必要 → task_identification  
3. 複数作業の分割が必要 → work_breakdown
4. 十分な情報が得られた → なし（nextSteps空配列）

選択基準：
- 時間が曖昧 → time_detail
- タスクが特定できない → task_identification
- 複数の作業が混在 → work_breakdown
- 情報が十分 → 完了
`

    case 'time_detail':
      return basePrompt + `
現在のステップ: 時間の詳細確認

ユーザーの回答から実際の作業時間を抽出してください。
actualMinutesを更新し、必要に応じて次のステップを決定：
- task_identification: タスクがまだ特定できていない場合
- work_breakdown: 複数作業がある場合  
- なし: 完了
`

    case 'task_identification':
      return basePrompt + `
現在のステップ: タスク/プロジェクトの特定

利用可能なタスクから最適なものを選択肢として提示するか、
新規タスクの作成が必要かを判断してください。

type: "choice" で既存タスクの選択肢を提示するか、
新規作成の確認をしてください。
`

    case 'work_breakdown':
      return basePrompt + `
現在のステップ: 複数作業の分割

ユーザーの回答から複数の作業を分割し、
それぞれについて個別のextractedDataを作成してください。

次のステップで各作業の詳細を確認します。
`

    default:
      return basePrompt + `
汎用ステップとして処理してください。
ユーザーの回答に基づいて適切なデータを抽出し、
必要に応じて次のステップを決定してください。
`
  }
}

function parseGuidedResponse(aiResponse: string, stepId: string) {
  try {
    // Clean the response to extract JSON
    const cleanedResponse = cleanJsonResponse(aiResponse)
    const parsed = JSON.parse(cleanedResponse)
    
    // Validate the parsed response structure
    const validated = validateGuidedResponse(parsed, stepId)
    return validated
  } catch (parseError) {
    console.error('JSON parse error:', parseError)
    console.log('Raw AI response:', aiResponse)
    
    // Try to extract JSON from markdown code blocks
    const extractedJson = extractJsonFromMarkdown(aiResponse)
    if (extractedJson) {
      try {
        const parsed = JSON.parse(extractedJson)
        return validateGuidedResponse(parsed, stepId)
      } catch {
        // Fall through to fallback
      }
    }
    
    // Fallback: create a structured response
    return createFallbackResponse(aiResponse, stepId)
  }
}

function cleanJsonResponse(response: string): string {
  // Remove common non-JSON prefixes and suffixes
  let cleaned = response.trim()
  
  // Remove markdown code block indicators
  cleaned = cleaned.replace(/^```json\s*/i, '')
  cleaned = cleaned.replace(/^```\s*/i, '')
  cleaned = cleaned.replace(/\s*```$/, '')
  
  // Remove common AI response prefixes
  cleaned = cleaned.replace(/^(ここに|以下が|結果は|応答は).*?[\n\r]+/i, '')
  
  // Find JSON object boundaries
  const jsonStart = cleaned.indexOf('{')
  const jsonEnd = cleaned.lastIndexOf('}')
  
  if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
    cleaned = cleaned.substring(jsonStart, jsonEnd + 1)
  }
  
  return cleaned
}

function extractJsonFromMarkdown(text: string): string | null {
  // Try to extract JSON from markdown code blocks
  const codeBlockRegex = /```(?:json)?\s*(\{[\s\S]*?\})\s*```/i
  const match = text.match(codeBlockRegex)
  return match ? match[1] : null
}

function validateGuidedResponse(parsed: any, stepId: string): any {
  // Ensure required structure exists
  const validated = {
    extractedData: parsed.extractedData || {},
    nextSteps: Array.isArray(parsed.nextSteps) ? parsed.nextSteps : []
  }
  
  // Validate extractedData structure
  if (validated.extractedData && typeof validated.extractedData === 'object') {
    // Ensure numeric fields are actually numbers
    if (validated.extractedData.estimatedMinutes !== undefined) {
      validated.extractedData.estimatedMinutes = Number(validated.extractedData.estimatedMinutes) || 60
    }
    if (validated.extractedData.actualMinutes !== undefined) {
      validated.extractedData.actualMinutes = Number(validated.extractedData.actualMinutes) || 60
    }
    if (validated.extractedData.completionRate !== undefined) {
      validated.extractedData.completionRate = Math.min(100, Math.max(0, Number(validated.extractedData.completionRate) || 0))
    }
    
    // Ensure boolean fields
    if (validated.extractedData.isUrgent !== undefined) {
      validated.extractedData.isUrgent = Boolean(validated.extractedData.isUrgent)
    }
    
    // Ensure string fields are not null/undefined
    if (validated.extractedData.taskTitle && typeof validated.extractedData.taskTitle !== 'string') {
      validated.extractedData.taskTitle = String(validated.extractedData.taskTitle)
    }
  }
  
  // Validate nextSteps structure
  validated.nextSteps = validated.nextSteps.map((step: any) => ({
    id: step.id || 'unknown_step',
    question: step.question || 'Please provide more information.',
    type: ['text', 'choice', 'number', 'confirmation'].includes(step.type) ? step.type : 'text',
    choices: Array.isArray(step.choices) ? step.choices : undefined
  }))
  
  return validated
}

function createFallbackResponse(aiResponse: string, stepId: string) {
  // Extract basic information using regex patterns
  const timeMatch = aiResponse.match(/(\d+)\s*[時分]|(\d+)\s*minute|(\d+)\s*hour/)
  const estimatedMinutes = timeMatch ? (
    parseInt(timeMatch[1]) * (timeMatch[0].includes('時') ? 60 : 1) ||
    parseInt(timeMatch[2]) ||
    parseInt(timeMatch[3]) * 60
  ) : 60

  // Basic task extraction
  const lines = aiResponse.split('\n').filter(line => line.trim())
  const taskTitle = lines.find(line => 
    line.includes('作業') || line.includes('タスク') || line.includes('実装')
  )?.replace(/[•\-\*]\s*/, '').trim() || '作業内容の詳細確認が必要'

  const response = {
    extractedData: {
      taskTitle,
      description: aiResponse.substring(0, 200),
      estimatedMinutes,
      actualMinutes: estimatedMinutes,
      category: 'other',
      completionRate: 100,
      isUrgent: false
    },
    nextSteps: []
  }

  // Add next step based on current step
  if (stepId === 'work_overview') {
    response.nextSteps = [{
      id: 'time_detail',
      question: `「${taskTitle}」の作業時間をもう少し詳しく教えてください。\n実際に何時間（何分）くらいかかりましたか？`,
      type: 'text' as const
    }]
  }

  return response
}