'use client'

import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Send, Bot, User, Loader2, CheckCircle2, Edit3, ArrowRight, Mic } from 'lucide-react'
import { VoiceInput } from '@/components/features/voice/VoiceInput'

interface TaskData {
  taskId?: string
  taskTitle: string
  description?: string
  estimatedMinutes: number
  actualMinutes: number
  category: string
  completionRate: number
  isUrgent?: boolean
}

interface StepData {
  id: string
  question: string
  type: 'text' | 'choice' | 'number' | 'confirmation'
  choices?: string[]
  answer?: string
  completed: boolean
  extractedData?: Partial<TaskData>
}

interface GuidedReportInputProps {
  onTaskDataExtracted: (data: TaskData) => void
  onStepComplete?: (step: StepData) => void
  availableTasks?: Array<{ id: string; title: string; parent?: string }>
}

export function GuidedReportInput({ 
  onTaskDataExtracted, 
  onStepComplete,
  availableTasks = []
}: GuidedReportInputProps) {
  const [currentStepIndex, setCurrentStepIndex] = useState(0)
  const [input, setInput] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [extractedTasks, setExtractedTasks] = useState<TaskData[]>([])
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [inputMode, setInputMode] = useState<'text' | 'voice'>('text')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const [steps, setSteps] = useState<StepData[]>([
    {
      id: 'work_overview',
      question: '今日はどんな作業をされましたか？\n自然な言葉で教えてください。',
      type: 'text',
      completed: false
    }
  ])

  const currentStep = steps[currentStepIndex]

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [steps, currentStepIndex])

  const processUserInput = async (answer: string, stepId: string) => {
    setIsProcessing(true)
    
    try {
      const response = await fetch('/api/ai/guided-input', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          stepId,
          answer,
          previousSteps: steps.slice(0, currentStepIndex + 1),
          availableTasks,
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to process input')
      }

      const result = await response.json()
      
      // Update current step with answer and extracted data
      const updatedSteps = [...steps]
      updatedSteps[currentStepIndex] = {
        ...updatedSteps[currentStepIndex],
        answer,
        completed: true,
        extractedData: result.extractedData
      }

      // Add next steps if provided
      if (result.nextSteps && result.nextSteps.length > 0) {
        updatedSteps.push(...result.nextSteps)
      }

      setSteps(updatedSteps)
      onStepComplete?.(updatedSteps[currentStepIndex])

      // If this was the last step or no more steps, show confirmation
      if (!result.nextSteps || result.nextSteps.length === 0) {
        setShowConfirmation(true)
        // Combine all extracted data from all steps
        const allExtractedData = combineExtractedData(updatedSteps)
        setExtractedTasks(allExtractedData)
      } else {
        // Move to next step
        setCurrentStepIndex(currentStepIndex + 1)
      }

    } catch (error) {
      console.error('Error processing input:', error)
      // Add error handling UI here
    } finally {
      setIsProcessing(false)
    }
  }

  const combineExtractedData = (allSteps: StepData[]): TaskData[] => {
    const tasks: TaskData[] = []
    
    allSteps.forEach(step => {
      if (step.extractedData) {
        tasks.push({
          taskTitle: step.extractedData.taskTitle || 'Unknown Task',
          description: step.extractedData.description || step.answer,
          estimatedMinutes: step.extractedData.estimatedMinutes || 60,
          actualMinutes: step.extractedData.actualMinutes || step.extractedData.estimatedMinutes || 60,
          category: step.extractedData.category || 'other',
          completionRate: step.extractedData.completionRate || 100,
          taskId: step.extractedData.taskId,
          isUrgent: step.extractedData.isUrgent || false
        })
      }
    })

    return tasks
  }

  const handleSendMessage = async () => {
    if (!input.trim() || isProcessing || !currentStep) return

    await processUserInput(input.trim(), currentStep.id)
    setInput('')
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  const handleChoiceSelect = (choice: string) => {
    processUserInput(choice, currentStep.id)
  }

  const handleVoiceTranscript = (transcript: string) => {
    if (transcript.trim()) {
      setInput(transcript)
      setInputMode('text') // Switch back to text mode after voice input
    }
  }

  const handleConfirmTasks = () => {
    extractedTasks.forEach(task => {
      onTaskDataExtracted(task)
    })
    setShowConfirmation(false)
    // Reset component for next use
    resetComponent()
  }

  const resetComponent = () => {
    setCurrentStepIndex(0)
    setExtractedTasks([])
    setSteps([
      {
        id: 'work_overview',
        question: '今日はどんな作業をされましたか？\n自然な言葉で教えてください。',
        type: 'text',
        completed: false
      }
    ])
  }

  const editStep = (stepIndex: number) => {
    setCurrentStepIndex(stepIndex)
    setShowConfirmation(false)
    const updatedSteps = steps.slice(0, stepIndex + 1)
    setSteps(updatedSteps.map((step, index) => ({
      ...step,
      completed: index < stepIndex
    })))
  }

  if (showConfirmation) {
    return (
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-600" />
            内容を確認してください
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            {extractedTasks.map((task, index) => (
              <div key={index} className="border rounded-lg p-4 bg-gray-50">
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-medium text-gray-900">{task.taskTitle}</h4>
                    {task.description && (
                      <p className="text-sm text-gray-600 mt-1">{task.description}</p>
                    )}
                    <div className="flex gap-4 mt-2 text-sm text-gray-500">
                      <span>実績: {task.actualMinutes}分</span>
                      <span>完了率: {task.completionRate}%</span>
                      <Badge variant={task.isUrgent ? "destructive" : "secondary"}>
                        {task.isUrgent ? "突発" : task.category}
                      </Badge>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          
          <div className="flex gap-3">
            <Button onClick={handleConfirmTasks} className="flex-1">
              <CheckCircle2 className="h-4 w-4 mr-2" />
              この内容で日報に追加
            </Button>
            <Button variant="outline" onClick={() => setShowConfirmation(false)}>
              <Edit3 className="h-4 w-4 mr-2" />
              修正する
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-blue-600" />
          ガイド付き日報入力
        </CardTitle>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <span>ステップ {currentStepIndex + 1} / {steps.length}</span>
          <div className="flex-1 bg-gray-200 rounded-full h-2">
            <div 
              className="bg-blue-600 h-2 rounded-full transition-all"
              style={{ width: `${((currentStepIndex + 1) / steps.length) * 100}%` }}
            />
          </div>
        </div>
      </CardHeader>
      
      <CardContent>
        <div className="space-y-4 max-h-96 overflow-y-auto">
          {/* Previous completed steps */}
          {steps.slice(0, currentStepIndex).map((step, index) => (
            <div key={step.id} className="space-y-2">
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                  <Bot className="h-4 w-4 text-blue-600" />
                </div>
                <div className="flex-1">
                  <div className="bg-gray-100 rounded-lg p-3">
                    <p className="text-sm whitespace-pre-line">{step.question}</p>
                  </div>
                </div>
              </div>
              
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
                  <User className="h-4 w-4 text-green-600" />
                </div>
                <div className="flex-1 flex items-start justify-between">
                  <div className="bg-green-600 text-white rounded-lg p-3">
                    <p className="text-sm">{step.answer}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => editStep(index)}
                    className="ml-2"
                  >
                    <Edit3 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            </div>
          ))}

          {/* Current step */}
          {currentStep && (
            <div className="space-y-3">
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                  <Bot className="h-4 w-4 text-blue-600" />
                </div>
                <div className="flex-1">
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                    <p className="text-sm whitespace-pre-line">{currentStep.question}</p>
                  </div>
                </div>
              </div>

              {/* Input area */}
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
                  <User className="h-4 w-4 text-green-600" />
                </div>
                <div className="flex-1">
                  {currentStep.type === 'choice' && currentStep.choices ? (
                    <div className="space-y-2">
                      {currentStep.choices.map((choice, index) => (
                        <Button
                          key={index}
                          variant="outline"
                          onClick={() => handleChoiceSelect(choice)}
                          disabled={isProcessing}
                          className="w-full text-left justify-start"
                        >
                          <ArrowRight className="h-4 w-4 mr-2" />
                          {choice}
                        </Button>
                      ))}
                    </div>
                  ) : currentStep.type === 'number' ? (
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyPress={handleKeyPress}
                        placeholder="数値を入力..."
                        disabled={isProcessing}
                        className="flex-1"
                      />
                      <Button
                        onClick={handleSendMessage}
                        disabled={isProcessing || !input.trim()}
                      >
                        {isProcessing ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Input mode toggle */}
                      <div className="flex gap-2">
                        <Button
                          variant={inputMode === 'text' ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => setInputMode('text')}
                          disabled={isProcessing}
                        >
                          テキスト
                        </Button>
                        <Button
                          variant={inputMode === 'voice' ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => setInputMode('voice')}
                          disabled={isProcessing}
                        >
                          <Mic className="h-4 w-4 mr-1" />
                          音声
                        </Button>
                      </div>

                      {/* Input area */}
                      {inputMode === 'text' ? (
                        <div className="flex gap-2">
                          <Textarea
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyPress={handleKeyPress}
                            placeholder="回答を入力..."
                            disabled={isProcessing}
                            rows={2}
                            className="flex-1"
                          />
                          <Button
                            onClick={handleSendMessage}
                            disabled={isProcessing || !input.trim()}
                          >
                            {isProcessing ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Send className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <VoiceInput
                            onTranscript={handleVoiceTranscript}
                            disabled={isProcessing}
                            autoSend={false}
                          />
                          {input.trim() && (
                            <div className="flex gap-2">
                              <div className="flex-1 p-3 bg-gray-50 rounded-lg">
                                <div className="text-sm text-gray-600 mb-1">認識された内容:</div>
                                <div className="text-gray-900">{input}</div>
                              </div>
                              <Button
                                onClick={handleSendMessage}
                                disabled={isProcessing}
                              >
                                {isProcessing ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Send className="h-4 w-4" />
                                )}
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </CardContent>
    </Card>
  )
}