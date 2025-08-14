'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { 
  ChevronRight, 
  Plus, 
  Clock, 
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Trash2,
  Bot,
  Calendar,
  Target
} from 'lucide-react'

interface TodoSuggestion {
  id?: string
  title: string
  estimatedMinutes: number
  reason: string
  priority: 'high' | 'medium' | 'low'
  source: 'carryover' | 'recurring' | 'ai_generated'
  childTaskId?: string
  parentTask?: string
  childTask?: string
  selected?: boolean
  sortOrder?: number
}

interface UrgentTask {
  id: string
  title: string
  description: string
  spentMinutes: number
  category: string
  action?: 'convert' | 'ignore'
  childTaskId?: string
  newTitle?: string
}

export default function TomorrowPage() {
  const router = useRouter()
  const [suggestions, setSuggestions] = useState<{
    carryOver: TodoSuggestion[]
    recurring: TodoSuggestion[]
    aiGenerated: TodoSuggestion[]
  }>({
    carryOver: [],
    recurring: [],
    aiGenerated: []
  })
  const [urgentTasks, setUrgentTasks] = useState<UrgentTask[]>([])
  const [selectedTodos, setSelectedTodos] = useState<TodoSuggestion[]>([])
  const [totalMinutes, setTotalMinutes] = useState(0)
  const [warnings, setWarnings] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [editingTodo, setEditingTodo] = useState<string | null>(null)

  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  const tomorrowStr = tomorrow.toLocaleDateString('ja-JP', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long'
  })

  useEffect(() => {
    loadSuggestions()
  }, [])

  const loadSuggestions = async () => {
    try {
      setIsLoading(true)
      const response = await fetch('/api/tomorrow/suggestions')
      
      if (!response.ok) {
        throw new Error('Failed to load suggestions')
      }

      const data = await response.json()
      setSuggestions(data.suggestions)
      setUrgentTasks(data.urgentTasksForReview || [])
      setTotalMinutes(data.totalMinutes)
      setWarnings(data.warnings || [])

      // Pre-select high priority items
      const preSelected = [
        ...data.suggestions.carryOver.filter((t: TodoSuggestion) => t.priority === 'high'),
        ...data.suggestions.aiGenerated.filter((t: TodoSuggestion) => t.priority === 'high')
      ].map((todo: TodoSuggestion, index: number) => ({
        ...todo,
        selected: true,
        sortOrder: index
      }))

      setSelectedTodos(preSelected)
    } catch (error) {
      console.error('Failed to load suggestions:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const toggleTodoSelection = (todo: TodoSuggestion) => {
    const isSelected = selectedTodos.some(t => 
      (t.id && t.id === todo.id) || (!t.id && t.title === todo.title)
    )

    if (isSelected) {
      setSelectedTodos(prev => prev.filter(t => 
        !((t.id && t.id === todo.id) || (!t.id && t.title === todo.title))
      ))
    } else {
      setSelectedTodos(prev => [...prev, {
        ...todo,
        selected: true,
        sortOrder: prev.length
      }])
    }
  }

  const updateTodo = (index: number, field: string, value: any) => {
    setSelectedTodos(prev => prev.map((todo, i) => 
      i === index ? { ...todo, [field]: value } : todo
    ))
  }

  const removeTodo = (index: number) => {
    setSelectedTodos(prev => prev.filter((_, i) => i !== index))
  }

  const addCustomTodo = () => {
    setSelectedTodos(prev => [...prev, {
      title: '',
      estimatedMinutes: 60,
      reason: '手動追加',
      priority: 'medium',
      source: 'ai_generated',
      selected: true,
      sortOrder: prev.length
    }])
    setEditingTodo((selectedTodos.length).toString())
  }

  const updateUrgentTask = (id: string, updates: Partial<UrgentTask>) => {
    setUrgentTasks(prev => prev.map(task =>
      task.id === id ? { ...task, ...updates } : task
    ))
  }

  const handleConfirm = async () => {
    try {
      setIsSaving(true)
      
      const todos = selectedTodos
        .filter(todo => todo.title.trim())
        .map((todo, index) => ({
          id: todo.id,
          childTaskId: todo.childTaskId || '', // This needs to be set properly
          title: todo.title,
          estimatedMinutes: todo.estimatedMinutes,
          sortOrder: index,
          description: todo.reason
        }))

      const urgentTaskConversions = urgentTasks
        .filter(task => task.action)
        .map(task => ({
          urgentTaskId: task.id,
          action: task.action!,
          childTaskId: task.childTaskId,
          title: task.newTitle || task.title
        }))

      const targetDate = tomorrow.toISOString().split('T')[0]

      const response = await fetch('/api/tomorrow/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          todos,
          urgentTaskConversions,
          targetDate
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to confirm tomorrow plan')
      }

      const result = await response.json()
      
      if (result.success) {
        router.push('/?date=' + targetDate)
      } else {
        console.error('Errors:', result.errors)
      }
    } catch (error) {
      console.error('Failed to confirm plan:', error)
    } finally {
      setIsSaving(false)
    }
  }

  const calculateTotalTime = () => {
    return selectedTodos.reduce((sum, todo) => sum + todo.estimatedMinutes, 0)
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'text-red-600 bg-red-50'
      case 'medium': return 'text-yellow-600 bg-yellow-50'
      case 'low': return 'text-green-600 bg-green-50'
      default: return 'text-gray-600 bg-gray-50'
    }
  }

  const getSourceIcon = (source: string) => {
    switch (source) {
      case 'carryover': return <ChevronRight className="h-4 w-4 text-orange-500" />
      case 'recurring': return <Calendar className="h-4 w-4 text-blue-500" />
      case 'ai_generated': return <Bot className="h-4 w-4 text-purple-500" />
      default: return <Target className="h-4 w-4 text-gray-500" />
    }
  }

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/3"></div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    )
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">🌅 明日の準備</h1>
        <p className="text-gray-600">{tomorrowStr}のTODO</p>
      </div>

      {warnings.length > 0 && (
        <Card className="mb-6 border-amber-200 bg-amber-50">
          <div className="p-4">
            <div className="flex items-center gap-2 text-amber-800 mb-2">
              <AlertTriangle className="h-5 w-5" />
              <span className="font-medium">注意事項</span>
            </div>
            <ul className="space-y-1 text-sm text-amber-700">
              {warnings.map((warning, index) => (
                <li key={index}>• {warning}</li>
              ))}
            </ul>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* AI Suggestions */}
        <Card>
          <div className="p-4 border-b">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Bot className="h-5 w-5 text-purple-600" />
              AI提案
            </h2>
          </div>
          <div className="p-4 space-y-4">
            {['carryOver', 'recurring', 'aiGenerated'].map(category => {
              const items = suggestions[category as keyof typeof suggestions]
              const categoryName = {
                carryOver: '継続タスク',
                recurring: '定期タスク', 
                aiGenerated: 'AI提案'
              }[category]

              if (items.length === 0) return null

              return (
                <div key={category}>
                  <h3 className="font-medium text-gray-700 mb-2">{categoryName}</h3>
                  <div className="space-y-2">
                    {items.map((todo, index) => {
                      const isSelected = selectedTodos.some(t => 
                        (t.id && t.id === todo.id) || (!t.id && t.title === todo.title)
                      )
                      
                      return (
                        <div
                          key={`${category}-${index}`}
                          className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                            isSelected ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
                          }`}
                          onClick={() => toggleTodoSelection(todo)}
                        >
                          <div className="flex items-start gap-2">
                            <Checkbox checked={isSelected} />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                {getSourceIcon(todo.source)}
                                <span className="font-medium text-sm">{todo.title}</span>
                                <span className={`px-2 py-1 rounded-full text-xs ${getPriorityColor(todo.priority)}`}>
                                  {todo.priority}
                                </span>
                              </div>
                              <p className="text-xs text-gray-600 mb-1">{todo.reason}</p>
                              <div className="flex items-center gap-2 text-xs text-gray-500">
                                <Clock className="h-3 w-3" />
                                <span>{todo.estimatedMinutes}分</span>
                                {todo.parentTask && (
                                  <span>• {todo.parentTask}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </Card>

        {/* Selected TODOs */}
        <Card>
          <div className="p-4 border-b">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">明日のTODO</h2>
              <Button
                onClick={addCustomTodo}
                size="sm"
                variant="outline"
              >
                <Plus className="h-4 w-4 mr-1" />
                追加
              </Button>
            </div>
          </div>
          <div className="p-4">
            {selectedTodos.length === 0 ? (
              <p className="text-gray-500 text-center py-8">
                左からTODOを選択してください
              </p>
            ) : (
              <div className="space-y-3">
                {selectedTodos.map((todo, index) => (
                  <div key={index} className="p-3 border rounded-lg">
                    {editingTodo === index.toString() ? (
                      <div className="space-y-2">
                        <Input
                          value={todo.title}
                          onChange={(e) => updateTodo(index, 'title', e.target.value)}
                          placeholder="TODO名"
                        />
                        <div className="flex gap-2">
                          <Input
                            type="number"
                            value={todo.estimatedMinutes}
                            onChange={(e) => updateTodo(index, 'estimatedMinutes', parseInt(e.target.value))}
                            placeholder="時間(分)"
                            className="w-24"
                          />
                          <Button
                            onClick={() => setEditingTodo(null)}
                            size="sm"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            {getSourceIcon(todo.source)}
                            <span className="font-medium">{todo.title}</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm text-gray-500">
                            <Clock className="h-3 w-3" />
                            <span>{todo.estimatedMinutes}分</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            onClick={() => setEditingTodo(index.toString())}
                            size="sm"
                            variant="ghost"
                          >
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Button
                            onClick={() => removeTodo(index)}
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Urgent Tasks Review */}
      {urgentTasks.length > 0 && (
        <Card className="mb-6">
          <div className="p-4 border-b">
            <h2 className="text-lg font-semibold">💡 突発タスクの整理</h2>
            <p className="text-sm text-gray-600">突発的に発生したタスクを正式なタスクに変換するか決めてください</p>
          </div>
          <div className="p-4 space-y-4">
            {urgentTasks.map((task) => (
              <div key={task.id} className="p-3 border rounded-lg">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h4 className="font-medium">{task.title}</h4>
                    <p className="text-sm text-gray-600">{task.description}</p>
                    <p className="text-xs text-gray-500">作業時間: {task.spentMinutes}分</p>
                  </div>
                </div>
                <div className="flex gap-2 mt-3">
                  <Button
                    onClick={() => updateUrgentTask(task.id, { action: 'convert' })}
                    size="sm"
                    variant={task.action === 'convert' ? 'default' : 'outline'}
                  >
                    タスク化
                  </Button>
                  <Button
                    onClick={() => updateUrgentTask(task.id, { action: 'ignore' })}
                    size="sm"
                    variant={task.action === 'ignore' ? 'default' : 'outline'}
                  >
                    突発のまま
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Summary */}
      <Card className="mb-6">
        <div className="p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">📊 サマリー</h2>
            <div className="text-right">
              <div className="text-2xl font-bold text-blue-600">
                {Math.round(calculateTotalTime() / 60 * 10) / 10}時間
              </div>
              <div className="text-sm text-gray-500">
                {calculateTotalTime()}分 / {selectedTodos.length}件
              </div>
            </div>
          </div>
          
          {calculateTotalTime() > 480 && (
            <div className="flex items-center gap-2 text-amber-700 bg-amber-50 p-3 rounded-lg">
              <AlertTriangle className="h-5 w-5" />
              <span className="text-sm">
                8時間を超えています。優先度を見直すことをお勧めします。
              </span>
            </div>
          )}
        </div>
      </Card>

      {/* Actions */}
      <div className="flex gap-3 justify-end">
        <Button
          onClick={() => router.push('/reports')}
          variant="outline"
        >
          キャンセル
        </Button>
        <Button
          onClick={handleConfirm}
          disabled={isSaving || selectedTodos.length === 0}
          className="bg-blue-600 hover:bg-blue-700"
        >
          {isSaving ? '保存中...' : '明日の予定を確定'}
        </Button>
      </div>
    </div>
  )
}