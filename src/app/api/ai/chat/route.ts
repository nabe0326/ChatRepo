import { NextRequest, NextResponse } from 'next/server'
import { generateChatResponse, retryWithBackoff, type ConversationType } from '@/lib/openai/client'
import { createClient } from '@/lib/supabase/server'

interface ChatRequest {
  message: string
  conversationType: ConversationType
  context?: {
    reportDate?: string
    todos?: any[]
    previousMessages?: Array<{ role: string; content: string }>
  }
}

export async function POST(request: NextRequest) {
  try {
    console.log('AI Chat API called')
    const supabase = await createClient()
    
    console.log('Getting session...')
    const { data: { session }, error: sessionError } = await supabase.auth.getSession()
    
    if (sessionError) {
      console.error('Session error:', sessionError)
      return NextResponse.json({ error: 'Authentication error' }, { status: 401 })
    }

    if (!session) {
      console.log('No session found')
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    console.log('Session found for user:', session.user.id)

    const body: ChatRequest = await request.json()
    const { message, conversationType, context } = body

    console.log('Request body:', { message, conversationType })

    if (!message || !conversationType) {
      return NextResponse.json(
        { error: 'Message and conversation type are required' },
        { status: 400 }
      )
    }

    // Check if OpenAI API key is available
    if (!process.env.OPENAI_API_KEY) {
      console.error('OPENAI_API_KEY not found')
      return NextResponse.json(
        { error: 'AI service not configured' },
        { status: 500 }
      )
    }

    // Build system prompt based on conversation type
    const systemPrompt = getSystemPrompt(conversationType, context)
    
    // Build conversation history
    const messages = [
      { role: 'system' as const, content: systemPrompt },
      ...(context?.previousMessages?.slice(-5) || []).map(msg => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.content
      })),
      { role: 'user' as const, content: message }
    ]

    // Generate AI response with retry logic
    const aiResponse = await retryWithBackoff(async () => {
      return generateChatResponse(messages, {
        temperature: conversationType === 'report_creation' ? 0.7 : 0.3,
        maxTokens: 1500
      })
    })

    // Parse response and extract suggestions/follow-ups
    const parsedResponse = parseAIResponse(aiResponse, conversationType)

    // Save conversation to database
    await saveConversation(supabase, session.user.id, {
      conversationType,
      userMessage: message,
      aiResponse: aiResponse,
      context
    })

    return NextResponse.json(parsedResponse)
  } catch (error: any) {
    console.error('AI chat error:', error)
    return NextResponse.json(
      { error: error.message || 'AI service error' },
      { status: 500 }
    )
  }
}

function getSystemPrompt(conversationType: ConversationType, context?: any): string {
  switch (conversationType) {
    case 'report_creation':
      return `あなたは日報作成支援AIです。ユーザーの作業内容を聞き取り、詳細な情報を引き出してください。

特徴:
- 親しみやすく、自然な会話を心がける
- 作業の詳細を深堀りする質問をする
- 時間や成果物について具体的に聞く
- 課題や困ったことも積極的に聞く

回答形式:
- 自然な日本語で会話
- 必要に応じて確認質問を含める
- 作業の成果や学びを引き出す`

    case 'todo_suggestion':
      return `あなたは明日のTODO提案AIです。今日の作業状況を分析し、明日の最適なTODOを提案してください。

分析観点:
- 未完了・部分完了タスクの継続性
- 課題解決に必要な作業
- 生産性向上のための提案
- 現実的な時間配分

回答形式:
JSON形式で具体的な提案を含める`

    case 'task_matching':
      return `あなたはタスクマッチングAIです。ユーザーの作業内容を既存のタスクと照合し、適切な分類をしてください。

${context?.availableTasks ? `
利用可能なタスク:
${JSON.stringify(context.availableTasks, null, 2)}
` : ''}

回答形式:
- 既存タスクとの関連性を分析
- 新規タスクの必要性を判断
- JSON形式で結果を返す`

    default:
      return 'あなたは日報管理システムのAIアシスタントです。ユーザーをサポートしてください。'
  }
}

function parseAIResponse(aiResponse: string, conversationType: ConversationType) {
  try {
    // Try to parse as JSON first (for structured responses)
    const parsed = JSON.parse(aiResponse)
    return {
      reply: parsed.reply || aiResponse,
      suggestions: parsed.suggestions || [],
      followUpQuestions: parsed.followUpQuestions || []
    }
  } catch {
    // If not JSON, treat as plain text response
    const suggestions = extractSuggestions(aiResponse)
    const followUpQuestions = extractFollowUpQuestions(aiResponse)
    
    return {
      reply: aiResponse,
      suggestions,
      followUpQuestions
    }
  }
}

function extractSuggestions(text: string) {
  // Extract potential task suggestions from text
  const suggestions = []
  const lines = text.split('\n')
  
  for (const line of lines) {
    if (line.includes('提案') || line.includes('おすすめ') || line.includes('TODO')) {
      // Simple heuristic to extract suggestions
      const match = line.match(/(\d+分)/)
      if (match) {
        suggestions.push({
          taskTitle: line.replace(/[•\-\*]\s*/, '').trim(),
          estimatedMinutes: parseInt(match[1]),
          reason: '会話から抽出'
        })
      }
    }
  }
  
  return suggestions
}

function extractFollowUpQuestions(text: string) {
  // Extract questions from text
  const questions = []
  const lines = text.split('\n')
  
  for (const line of lines) {
    if (line.includes('？') || line.includes('?')) {
      const question = line.trim()
      if (question.length > 5 && question.length < 100) {
        questions.push(question)
      }
    }
  }
  
  return questions.slice(0, 3) // Limit to 3 questions
}

async function saveConversation(
  supabase: any,
  userId: string,
  data: {
    conversationType: ConversationType
    userMessage: string
    aiResponse: string
    context?: any
  }
) {
  try {
    await supabase
      .from('ai_conversations')
      .insert({
        user_id: userId,
        conversation_type: data.conversationType,
        messages: [
          { role: 'user', content: data.userMessage, timestamp: new Date().toISOString() },
          { role: 'assistant', content: data.aiResponse, timestamp: new Date().toISOString() }
        ]
      })
  } catch (error) {
    console.error('Failed to save conversation:', error)
    // Don't throw error - conversation saving is not critical
  }
}