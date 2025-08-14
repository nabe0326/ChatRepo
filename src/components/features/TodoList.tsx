'use client'

import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { Todo } from '@/types'
import { Plus, Clock, Edit, Trash2, Play, CheckCircle, Circle, XCircle } from 'lucide-react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

const createTodoSchema = z.object({
  title: z.string().min(1, 'タイトルを入力してください'),
  description: z.string().optional(),
  scheduledDate: z.string().min(1, '予定日を入力してください'),
  estimatedMinutes: z.number().min(1, '見積もり時間を入力してください'),
})

const updateTodoSchema = z.object({
  title: z.string().min(1, 'タイトルを入力してください').optional(),
  description: z.string().optional(),
  scheduledDate: z.string().optional(),
  estimatedMinutes: z.number().min(1).optional(),
  actualMinutes: z.number().min(0).optional(),
  completionRate: z.number().min(0).max(100).optional(),
})

type CreateTodoForm = z.infer<typeof createTodoSchema>
type UpdateTodoForm = z.infer<typeof updateTodoSchema>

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

interface TodoListProps {
  childTaskId?: string
  todos: TodoWithTask[]
  onTodosUpdate: () => void
  showCreateForm?: boolean
}

export default function TodoList({
  childTaskId,
  todos,
  onTodosUpdate,
  showCreateForm: allowCreateForm = true,
}: TodoListProps) {
  const { toast } = useToast()
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [editingTodo, setEditingTodo] = useState<TodoWithTask | null>(null)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [deletingTodo, setDeletingTodo] = useState<TodoWithTask | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<CreateTodoForm>({
    resolver: zodResolver(createTodoSchema),
    defaultValues: {
      scheduledDate: new Date().toISOString().split('T')[0], // 今日の日付
      estimatedMinutes: 60, // デフォルト1時間
    }
  })

  const {
    register: registerEdit,
    handleSubmit: handleSubmitEdit,
    formState: { errors: editErrors },
    reset: resetEdit,
    setValue: setValueEdit,
  } = useForm<UpdateTodoForm>({
    resolver: zodResolver(updateTodoSchema),
  })

  const createTodo = async (data: CreateTodoForm) => {
    if (!childTaskId) {
      toast({
        variant: 'destructive',
        title: 'エラー',
        description: '子タスクが選択されていません',
      })
      return
    }

    try {
      const response = await fetch('/api/todos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          childTaskId,
          ...data,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'TODOの作成に失敗しました')
      }

      toast({
        title: '作成完了',
        description: 'TODOを作成しました',
      })

      setShowCreateForm(false)
      reset()
      onTodosUpdate()
    } catch (error) {
      console.error('Todo creation error:', error)
      toast({
        variant: 'destructive',
        title: 'エラー',
        description: error instanceof Error ? error.message : 'TODOの作成に失敗しました',
      })
    }
  }

  const updateTodo = async (data: UpdateTodoForm) => {
    if (!editingTodo) return

    try {
      const response = await fetch(`/api/todos/${editingTodo.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'TODOの更新に失敗しました')
      }

      toast({
        title: '更新完了',
        description: 'TODOを更新しました',
      })

      setShowEditDialog(false)
      setEditingTodo(null)
      resetEdit()
      onTodosUpdate()
    } catch (error) {
      console.error('Todo update error:', error)
      toast({
        variant: 'destructive',
        title: 'エラー',
        description: error instanceof Error ? error.message : 'TODOの更新に失敗しました',
      })
    }
  }

  const updateTodoStatus = async (todoId: string, status: string, additionalData?: Record<string, number>) => {
    try {
      const response = await fetch(`/api/todos/${todoId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status,
          ...additionalData,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'TODOの更新に失敗しました')
      }

      onTodosUpdate()
    } catch (error) {
      console.error('Todo status update error:', error)
      toast({
        variant: 'destructive',
        title: 'エラー',
        description: error instanceof Error ? error.message : 'TODOの更新に失敗しました',
      })
    }
  }

  const deleteTodo = async () => {
    if (!deletingTodo) return

    try {
      const response = await fetch(`/api/todos/${deletingTodo.id}`, {
        method: 'DELETE',
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'TODOの削除に失敗しました')
      }

      toast({
        title: '削除完了',
        description: 'TODOを削除しました',
      })

      setShowDeleteDialog(false)
      setDeletingTodo(null)
      onTodosUpdate()
    } catch (error) {
      console.error('Todo deletion error:', error)
      toast({
        variant: 'destructive',
        title: 'エラー',
        description: error instanceof Error ? error.message : 'TODOの削除に失敗しました',
      })
    }
  }

  const openEditDialog = (todo: TodoWithTask) => {
    setEditingTodo(todo)
    setValueEdit('title', todo.title)
    setValueEdit('description', todo.description || '')
    setValueEdit('scheduledDate', todo.scheduled_date)
    setValueEdit('estimatedMinutes', todo.estimated_minutes)
    setValueEdit('actualMinutes', todo.actual_minutes || 0)
    setValueEdit('completionRate', todo.completion_rate)
    setShowEditDialog(true)
  }

  const openDeleteDialog = (todo: TodoWithTask) => {
    setDeletingTodo(todo)
    setShowDeleteDialog(true)
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-green-600" />
      case 'in_progress':
        return <Play className="w-4 h-4 text-blue-600" />
      case 'cancelled':
        return <XCircle className="w-4 h-4 text-red-600" />
      default:
        return <Circle className="w-4 h-4 text-gray-400" />
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'text-green-600 bg-green-50'
      case 'in_progress':
        return 'text-blue-600 bg-blue-50'
      case 'cancelled':
        return 'text-red-600 bg-red-50'
      default:
        return 'text-gray-600 bg-gray-50'
    }
  }

  const getStatusText = (status: string) => {
    switch (status) {
      case 'completed':
        return '完了'
      case 'in_progress':
        return '実行中'
      case 'cancelled':
        return 'キャンセル'
      default:
        return '未開始'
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

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h6 className="text-sm font-medium text-gray-900">TODO</h6>
        {allowCreateForm && childTaskId && (
          <Button size="sm" variant="outline" onClick={() => setShowCreateForm(true)}>
            <Plus className="w-3 h-3 mr-1" />
            TODO追加
          </Button>
        )}
      </div>

      {/* TODO作成フォーム */}
      {showCreateForm && (
        <Card>
          <CardContent className="pt-4">
            <form onSubmit={handleSubmit(createTodo)} className="space-y-3">
              <div>
                <Label htmlFor="todo-title">タイトル</Label>
                <Input
                  id="todo-title"
                  placeholder="例: API設計書作成"
                  {...register('title')}
                />
                {errors.title && (
                  <p className="text-sm text-red-600">{errors.title.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="todo-description">説明</Label>
                <Textarea
                  id="todo-description"
                  placeholder="作業の詳細"
                  rows={2}
                  {...register('description')}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="todo-scheduledDate">予定日</Label>
                  <Input
                    id="todo-scheduledDate"
                    type="date"
                    {...register('scheduledDate')}
                  />
                  {errors.scheduledDate && (
                    <p className="text-sm text-red-600">{errors.scheduledDate.message}</p>
                  )}
                </div>

                <div>
                  <Label htmlFor="todo-estimatedMinutes">見積もり時間（分）</Label>
                  <Input
                    id="todo-estimatedMinutes"
                    type="number"
                    min="1"
                    step="15"
                    {...register('estimatedMinutes', { valueAsNumber: true })}
                  />
                  {errors.estimatedMinutes && (
                    <p className="text-sm text-red-600">{errors.estimatedMinutes.message}</p>
                  )}
                </div>
              </div>

              <div className="flex space-x-2">
                <Button type="submit" size="sm">
                  作成
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setShowCreateForm(false)
                    reset()
                  }}
                >
                  キャンセル
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* TODO一覧 */}
      {todos.length === 0 ? (
        <p className="text-gray-500 text-sm py-2">まだTODOがありません</p>
      ) : (
        <div className="space-y-2">
          {todos.map((todo) => (
            <div
              key={todo.id}
              className="flex items-center space-x-3 p-3 border rounded-lg hover:bg-gray-50"
            >
              <button
                onClick={() => {
                  const newStatus = todo.status === 'completed' ? 'pending' : 
                                  todo.status === 'pending' ? 'in_progress' :
                                  todo.status === 'in_progress' ? 'completed' : 'pending'
                  const additionalData: Record<string, number> = newStatus === 'completed' ? 
                    { completionRate: 100, actualMinutes: todo.estimated_minutes } : 
                    newStatus === 'in_progress' ? { completionRate: 50 } : 
                    { completionRate: 0, actualMinutes: 0 }
                  updateTodoStatus(todo.id, newStatus, additionalData)
                }}
              >
                {getStatusIcon(todo.status)}
              </button>

              <div className="flex-1 min-w-0">
                <div className="flex items-center space-x-2">
                  <h6 className={`font-medium text-sm ${todo.status === 'completed' ? 'line-through text-gray-500' : 'text-gray-900'}`}>
                    {todo.title}
                  </h6>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(todo.status)}`}>
                    {getStatusText(todo.status)}
                  </span>
                </div>
                
                {todo.description && (
                  <p className="text-xs text-gray-600 mt-1">{todo.description}</p>
                )}

                <div className="flex items-center space-x-4 text-xs text-gray-500 mt-1">
                  <div className="flex items-center space-x-1">
                    <Clock className="w-3 h-3" />
                    <span>予定: {formatDuration(todo.estimated_minutes)}</span>
                  </div>
                  {todo.actual_minutes && (
                    <span>実績: {formatDuration(todo.actual_minutes)}</span>
                  )}
                  {todo.completion_rate > 0 && (
                    <span>進捗: {todo.completion_rate}%</span>
                  )}
                  <span>予定日: {todo.scheduled_date}</span>
                </div>

                {/* 進捗バー */}
                {todo.completion_rate > 0 && (
                  <div className="mt-1">
                    <div className="w-full bg-gray-200 rounded-full h-1">
                      <div
                        className="bg-blue-600 h-1 rounded-full transition-all duration-300"
                        style={{ width: `${todo.completion_rate}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex space-x-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="p-1"
                  onClick={() => openEditDialog(todo)}
                >
                  <Edit className="w-3 h-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="p-1"
                  onClick={() => openDeleteDialog(todo)}
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 編集ダイアログ */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>TODOを編集</DialogTitle>
            <DialogDescription>
              TODOの情報を更新します
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitEdit(updateTodo)} className="space-y-4">
            <div>
              <Label htmlFor="edit-todo-title">タイトル</Label>
              <Input
                id="edit-todo-title"
                placeholder="例: API設計書作成"
                {...registerEdit('title')}
              />
              {editErrors.title && (
                <p className="text-sm text-red-600">{editErrors.title.message}</p>
              )}
            </div>

            <div>
              <Label htmlFor="edit-todo-description">説明</Label>
              <Textarea
                id="edit-todo-description"
                placeholder="作業の詳細"
                rows={2}
                {...registerEdit('description')}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="edit-todo-scheduledDate">予定日</Label>
                <Input
                  id="edit-todo-scheduledDate"
                  type="date"
                  {...registerEdit('scheduledDate')}
                />
              </div>

              <div>
                <Label htmlFor="edit-todo-estimatedMinutes">見積もり時間（分）</Label>
                <Input
                  id="edit-todo-estimatedMinutes"
                  type="number"
                  min="1"
                  step="15"
                  {...registerEdit('estimatedMinutes', { valueAsNumber: true })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="edit-todo-actualMinutes">実績時間（分）</Label>
                <Input
                  id="edit-todo-actualMinutes"
                  type="number"
                  min="0"
                  step="15"
                  {...registerEdit('actualMinutes', { valueAsNumber: true })}
                />
              </div>

              <div>
                <Label htmlFor="edit-todo-completionRate">完了率（%）</Label>
                <Input
                  id="edit-todo-completionRate"
                  type="number"
                  min="0"
                  max="100"
                  step="10"
                  {...registerEdit('completionRate', { valueAsNumber: true })}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="submit">更新</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowEditDialog(false)
                  setEditingTodo(null)
                  resetEdit()
                }}
              >
                キャンセル
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 削除確認ダイアログ */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>TODOを削除</DialogTitle>
            <DialogDescription>
              この操作は取り消せません。TODO「{deletingTodo?.title}」を削除します。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="destructive" onClick={deleteTodo}>
              削除
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setShowDeleteDialog(false)
                setDeletingTodo(null)
              }}
            >
              キャンセル
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}