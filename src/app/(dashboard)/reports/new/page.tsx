'use client'

import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/hooks/use-toast'
import { Todo } from '@/types'
import { CheckCircle, Circle, AlertCircle, Plus, MessageSquare, List } from 'lucide-react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ChatInterface } from '@/components/features/ai/ChatInterface'
import { GuidedReportInput } from '@/components/features/ai/GuidedReportInput'
import { WorkTemplates } from '@/components/features/templates/WorkTemplates'

const createReportSchema = z.object({
  reportDate: z.string().min(1, '日報日付を入力してください'),
  moodScore: z.number().min(1).max(5).optional(),
  challenges: z.string().optional(),
  tomorrowPlan: z.string().optional(),
})

type CreateReportForm = z.infer<typeof createReportSchema>

interface TodoWithTask extends Todo {
  child_task?: {
    id: string
    title: string
    parent_task: {
      id: string
      title: string
    }
  }
}

interface TodoUpdate {
  todoId: string
  status: 'completed' | 'partial' | 'cancelled'
  actualMinutes: number
  completionRate: number
  notes?: string
}

interface UrgentTask {
  title: string
  description?: string
  spentMinutes: number
  category: string
}

export default function NewReportPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const router = useRouter()
  const [todos, setTodos] = useState<TodoWithTask[]>([])
  const [todoUpdates, setTodoUpdates] = useState<Record<string, TodoUpdate>>({})
  const [urgentTasks, setUrgentTasks] = useState<UrgentTask[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [activeTab, setActiveTab] = useState<'normal' | 'ai' | 'template'>('normal')

  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
  } = useForm<CreateReportForm>({
    resolver: zodResolver(createReportSchema),
    defaultValues: {
      reportDate: format(new Date(), 'yyyy-MM-dd'),
      moodScore: 3,
    }
  })

  const reportDate = watch('reportDate')

  useEffect(() => {
    if (user && reportDate) {
      fetchTodosForDate(reportDate)
    }
  }, [user, reportDate])

  const fetchTodosForDate = async (date: string) => {
    try {
      const response = await fetch(`/api/todos?date=${date}`)
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'TODOの取得に失敗しました')
      }

      setTodos(data.todos)
      
      // TODO更新の初期値を設定
      const initialUpdates: Record<string, TodoUpdate> = {}
      data.todos.forEach((todo: TodoWithTask) => {
        initialUpdates[todo.id] = {
          todoId: todo.id,
          status: todo.status === 'completed' ? 'completed' : 'partial',
          actualMinutes: todo.actual_minutes || todo.estimated_minutes,
          completionRate: todo.completion_rate || (todo.status === 'completed' ? 100 : 0),
          notes: '',
        }
      })
      setTodoUpdates(initialUpdates)
    } catch (error) {
      console.error('Todos fetch error:', error)
      toast({
        variant: "destructive",
        title: "エラー",
        description: error instanceof Error ? error.message : "TODOの取得に失敗しました",
      })
    } finally {
      setLoading(false)
    }
  }

  const updateTodoStatus = (todoId: string, field: keyof TodoUpdate, value: string | number) => {
    setTodoUpdates(prev => ({
      ...prev,
      [todoId]: {
        ...prev[todoId],
        [field]: value,
      }
    }))
  }

  const addUrgentTask = () => {
    setUrgentTasks(prev => [...prev, {
      title: '',
      description: '',
      spentMinutes: 0,
      category: 'other',
    }])
  }

  const updateUrgentTask = (index: number, field: keyof UrgentTask, value: string | number) => {
    setUrgentTasks(prev => prev.map((task, i) => i === index ? { ...task, [field]: value } : task))
  }

  const removeUrgentTask = (index: number) => {
    setUrgentTasks(prev => prev.filter((_, i) => i !== index))
  }

  const createReport = async (data: CreateReportForm) => {
    setSubmitting(true)
    try {
      const validTodoUpdates = Object.values(todoUpdates).filter(update => 
        todos.find(todo => todo.id === update.todoId)
      )

      const validUrgentTasks = urgentTasks.filter(task => task.title.trim() !== '')

      const response = await fetch('/api/reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...data,
          todoUpdates: validTodoUpdates,
          urgentTasks: validUrgentTasks,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || '日報の作成に失敗しました')
      }

      toast({
        title: "作成完了",
        description: "日報を作成しました",
      })

      router.push('/reports')
    } catch (error) {
      console.error('Report creation error:', error)
      toast({
        variant: "destructive",
        title: "エラー",
        description: error instanceof Error ? error.message : "日報の作成に失敗しました",
      })
    } finally {
      setSubmitting(false)
    }
  }

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    if (hours > 0) {
      return `${hours}時間${mins > 0 ? mins + '分' : ''}`
    }
    return `${mins}分`
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-green-600" />
      case 'partial':
        return <AlertCircle className="w-4 h-4 text-yellow-600" />
      case 'cancelled':
        return <Circle className="w-4 h-4 text-red-600" />
      default:
        return <Circle className="w-4 h-4 text-gray-400" />
    }
  }

  const handleAiTaskSuggestion = (suggestion: any) => {
    // AI提案からTODO更新やタスク作成を処理
    if (suggestion.taskId) {
      // 既存タスクの更新
      const existingUpdate = todoUpdates[suggestion.taskId]
      if (existingUpdate) {
        setTodoUpdates(prev => ({
          ...prev,
          [suggestion.taskId]: {
            ...existingUpdate,
            actualMinutes: suggestion.estimatedMinutes || existingUpdate.actualMinutes,
            status: 'completed'
          }
        }))
      }
    } else {
      // 新しい突発タスクとして追加
      setUrgentTasks(prev => [...prev, {
        title: suggestion.taskTitle,
        description: suggestion.reason || '',
        spentMinutes: suggestion.estimatedMinutes || 60,
        category: 'other'
      }])
    }
  }

  const handleAiMessage = (message: string) => {
    // AI対話からの入力を処理
    console.log('AI message received:', message)
  }

  const handleGuidedTaskData = (taskData: any) => {
    // ガイド付き入力からのタスクデータを処理
    if (taskData.taskId && todoUpdates[taskData.taskId]) {
      // 既存TODOの更新
      setTodoUpdates(prev => ({
        ...prev,
        [taskData.taskId]: {
          ...prev[taskData.taskId],
          status: taskData.completionRate >= 100 ? 'completed' : 
                  taskData.completionRate > 0 ? 'partial' : 'cancelled',
          actualMinutes: taskData.actualMinutes,
          completionRate: taskData.completionRate,
          notes: taskData.description || ''
        }
      }))
    } else {
      // 新しい突発タスクとして追加
      const newUrgentTask: UrgentTask = {
        title: taskData.taskTitle,
        description: taskData.description || '',
        spentMinutes: taskData.actualMinutes || taskData.estimatedMinutes || 60,
        category: taskData.category || 'other'
      }
      setUrgentTasks(prev => [...prev, newUrgentTask])
    }

    toast({
      title: "タスクを追加しました",
      description: `「${taskData.taskTitle}」を日報に追加しました`,
    })
  }

  const getAvailableTasksForGuided = () => {
    // 利用可能なタスクを取得（TODO一覧から）
    return todos.map(todo => ({
      id: todo.id,
      title: todo.title,
      parent: todo.child_task?.parent_task.title
    }))
  }

  const handleTemplateSelect = (template: any) => {
    // テンプレートから突発タスクを作成
    const newUrgentTask: UrgentTask = {
      title: template.title,
      description: template.description,
      spentMinutes: template.estimatedMinutes,
      category: template.category === 'urgent' ? 'other' : template.category
    }
    
    setUrgentTasks(prev => [...prev, newUrgentTask])
    
    toast({
      title: "テンプレートを追加しました",
      description: `「${template.title}」を日報に追加しました`,
    })

    // 通常入力タブに切り替え
    setActiveTab('normal')
  }

  const getTotalSummary = () => {
    const totalPlanned = todos.reduce((sum, todo) => sum + todo.estimated_minutes, 0)
    const totalActual = Object.values(todoUpdates).reduce((sum, update) => sum + update.actualMinutes, 0)
    const totalUrgent = urgentTasks.reduce((sum, task) => sum + task.spentMinutes, 0)
    const completedCount = Object.values(todoUpdates).filter(update => update.status === 'completed').length
    const completionRate = todos.length > 0 ? Math.round((completedCount / todos.length) * 100) : 0

    return {
      totalPlanned,
      totalActual,
      totalUrgent,
      completionRate,
      totalTime: totalActual + totalUrgent,
    }
  }

  const summary = getTotalSummary()

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">読み込み中...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* ヘッダー */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            新しい日報
          </h1>
          <p className="text-gray-600">
            今日の作業内容を記録しましょう
          </p>
        </div>
        <Button variant="outline" onClick={() => router.back()}>
          戻る
        </Button>
      </div>

      <form onSubmit={handleSubmit(createReport)} className="space-y-6">
        {/* 基本情報 */}
        <Card>
          <CardHeader>
            <CardTitle>基本情報</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="reportDate">日報日付</Label>
                <Input
                  id="reportDate"
                  type="date"
                  {...register('reportDate')}
                />
                {errors.reportDate && (
                  <p className="text-sm text-red-600">{errors.reportDate.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="moodScore">今日の気分 (1-5)</Label>
                <Input
                  id="moodScore"
                  type="number"
                  min="1"
                  max="5"
                  {...register('moodScore', { valueAsNumber: true })}
                />
                <div className="text-xs text-gray-500 mt-1">
                  1: 😢 2: 😟 3: 😐 4: 😊 5: 😄
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* サマリー */}
        <Card>
          <CardHeader>
            <CardTitle>今日のサマリー</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{formatDuration(summary.totalPlanned)}</div>
                <div className="text-sm text-gray-600">予定時間</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">{formatDuration(summary.totalActual)}</div>
                <div className="text-sm text-gray-600">実績時間</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-orange-600">{formatDuration(summary.totalUrgent)}</div>
                <div className="text-sm text-gray-600">突発作業</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-600">{summary.completionRate}%</div>
                <div className="text-sm text-gray-600">完了率</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* TODO実績 */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>TODO実績</CardTitle>
                <CardDescription>
                  予定していたTODOの実施状況を記録してください
                </CardDescription>
              </div>
              <div className="flex bg-gray-100 rounded-lg p-1">
                <Button
                  type="button"
                  variant={activeTab === 'normal' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveTab('normal')}
                  className="flex items-center gap-2"
                >
                  <List className="h-4 w-4" />
                  通常入力
                </Button>
                <Button
                  type="button"
                  variant={activeTab === 'ai' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveTab('ai')}
                  className="flex items-center gap-2"
                >
                  <MessageSquare className="h-4 w-4" />
                  AI対話
                </Button>
                <Button
                  type="button"
                  variant={activeTab === 'template' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveTab('template')}
                  className="flex items-center gap-2"
                >
                  <Plus className="h-4 w-4" />
                  テンプレート
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {activeTab === 'normal' ? (
              todos.length === 0 ? (
                <p className="text-gray-500 text-center py-4">
                  この日のTODOはありません
                </p>
              ) : (
              <div className="space-y-4">
                {todos.map((todo) => {
                  const update = todoUpdates[todo.id]
                  if (!update) return null

                  return (
                    <div key={todo.id} className="border rounded-lg p-4">
                      <div className="flex items-start space-x-3">
                        {getStatusIcon(update.status)}
                        <div className="flex-1 space-y-3">
                          <div>
                            <h4 className="font-medium">{todo.title}</h4>
                            {todo.description && (
                              <p className="text-sm text-gray-600">{todo.description}</p>
                            )}
                            <div className="text-xs text-gray-500 mt-1">
                              {todo.child_task?.parent_task.title} &gt; {todo.child_task?.title}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                            <div>
                              <Label>ステータス</Label>
                              <select
                                value={update.status}
                                onChange={(e) => updateTodoStatus(todo.id, 'status', e.target.value)}
                                className="w-full mt-1 p-2 border rounded"
                              >
                                <option value="completed">完了</option>
                                <option value="partial">部分完了</option>
                                <option value="cancelled">キャンセル</option>
                              </select>
                            </div>

                            <div>
                              <Label>実績時間（分）</Label>
                              <Input
                                type="number"
                                min="0"
                                step="15"
                                value={update.actualMinutes}
                                onChange={(e) => updateTodoStatus(todo.id, 'actualMinutes', parseInt(e.target.value) || 0)}
                                className="mt-1"
                              />
                            </div>

                            <div>
                              <Label>完了率（%）</Label>
                              <Input
                                type="number"
                                min="0"
                                max="100"
                                step="10"
                                value={update.completionRate}
                                onChange={(e) => updateTodoStatus(todo.id, 'completionRate', parseInt(e.target.value) || 0)}
                                className="mt-1"
                              />
                            </div>

                            <div>
                              <Label>メモ</Label>
                              <Input
                                value={update.notes || ''}
                                onChange={(e) => updateTodoStatus(todo.id, 'notes', e.target.value)}
                                placeholder="メモ（任意）"
                                className="mt-1"
                              />
                            </div>
                          </div>

                          <div className="text-xs text-gray-500">
                            予定: {formatDuration(todo.estimated_minutes)} → 
                            実績: {formatDuration(update.actualMinutes)}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
              )
            ) : activeTab === 'ai' ? (
              <div className="space-y-4">
                <GuidedReportInput
                  onTaskDataExtracted={handleGuidedTaskData}
                  availableTasks={getAvailableTasksForGuided()}
                />
              </div>
            ) : (
              <div className="space-y-4">
                <WorkTemplates
                  onTemplateSelect={handleTemplateSelect}
                />
              </div>
            )}
          </CardContent>
        </Card>

        {/* 突発タスク */}
        <Card>
          <CardHeader>
            <CardTitle>突発タスク</CardTitle>
            <CardDescription>
              予定にはなかった作業があれば記録してください
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {urgentTasks.map((task, index) => (
                <div key={index} className="border rounded-lg p-4">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div>
                      <Label>タスク名</Label>
                      <Input
                        value={task.title}
                        onChange={(e) => updateUrgentTask(index, 'title', e.target.value)}
                        placeholder="例: 緊急バグ対応"
                        className="mt-1"
                      />
                    </div>

                    <div>
                      <Label>カテゴリ</Label>
                      <select
                        value={task.category}
                        onChange={(e) => updateUrgentTask(index, 'category', e.target.value)}
                        className="w-full mt-1 p-2 border rounded"
                      >
                        <option value="meeting">会議</option>
                        <option value="support">サポート</option>
                        <option value="bug_fix">バグ修正</option>
                        <option value="other">その他</option>
                      </select>
                    </div>

                    <div>
                      <Label>所要時間（分）</Label>
                      <Input
                        type="number"
                        min="0"
                        step="15"
                        value={task.spentMinutes}
                        onChange={(e) => updateUrgentTask(index, 'spentMinutes', parseInt(e.target.value) || 0)}
                        className="mt-1"
                      />
                    </div>

                    <div className="flex items-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => removeUrgentTask(index)}
                        className="w-full"
                      >
                        削除
                      </Button>
                    </div>
                  </div>

                  <div className="mt-3">
                    <Label>説明</Label>
                    <Textarea
                      value={task.description || ''}
                      onChange={(e) => updateUrgentTask(index, 'description', e.target.value)}
                      placeholder="詳細説明（任意）"
                      rows={2}
                      className="mt-1"
                    />
                  </div>
                </div>
              ))}

              <Button
                type="button"
                variant="outline"
                onClick={addUrgentTask}
                className="w-full"
              >
                <Plus className="w-4 h-4 mr-2" />
                突発タスクを追加
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* 振り返り */}
        <Card>
          <CardHeader>
            <CardTitle>振り返り</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="challenges">困ったこと・課題</Label>
              <Textarea
                id="challenges"
                placeholder="今日困ったことや課題があれば記録してください"
                rows={3}
                {...register('challenges')}
              />
            </div>

            <div>
              <Label htmlFor="tomorrowPlan">明日の予定</Label>
              <Textarea
                id="tomorrowPlan"
                placeholder="明日取り組む予定の作業があれば記録してください"
                rows={3}
                {...register('tomorrowPlan')}
              />
            </div>
          </CardContent>
        </Card>

        {/* 送信ボタン */}
        <div className="flex space-x-4">
          <Button
            type="submit"
            disabled={submitting}
            className="flex-1"
          >
            {submitting ? '作成中...' : '日報を作成'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => router.back()}
          >
            キャンセル
          </Button>
        </div>
      </form>
    </div>
  )
}