'use client'

import { useState } from 'react'
import { format } from 'date-fns'
import { ja } from 'date-fns/locale'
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
import { ChildTask, Todo } from '@/types'
import TodoList from './TodoList'
import { Plus, Calendar, Edit, Trash2, ChevronDown, ChevronRight } from 'lucide-react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

const createChildTaskSchema = z.object({
  title: z.string().min(1, 'タイトルを入力してください'),
  description: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
})

type CreateChildTaskForm = z.infer<typeof createChildTaskSchema>

interface ChildTaskWithTodos extends ChildTask {
  todos?: Todo[]
  todo_count: number
}

interface ChildTaskListProps {
  parentTaskId: string
  childTasks: ChildTaskWithTodos[]
  onTasksUpdate: () => void
}

export default function ChildTaskList({
  parentTaskId,
  childTasks,
  onTasksUpdate,
}: ChildTaskListProps) {
  const { toast } = useToast()
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [editingTask, setEditingTask] = useState<ChildTaskWithTodos | null>(null)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [deletingTask, setDeletingTask] = useState<ChildTaskWithTodos | null>(null)
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(new Set())
  const [taskTodos, setTaskTodos] = useState<Record<string, Todo[]>>({})

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<CreateChildTaskForm>({
    resolver: zodResolver(createChildTaskSchema),
  })

  const {
    register: registerEdit,
    handleSubmit: handleSubmitEdit,
    formState: { errors: editErrors },
    reset: resetEdit,
    setValue: setValueEdit,
  } = useForm<CreateChildTaskForm>({
    resolver: zodResolver(createChildTaskSchema),
  })

  const createChildTask = async (data: CreateChildTaskForm) => {
    try {
      const response = await fetch('/api/tasks/child', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          parentTaskId,
          ...data,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || '子タスクの作成に失敗しました')
      }

      toast({
        title: '作成完了',
        description: '子タスクを作成しました',
      })

      setShowCreateForm(false)
      reset()
      onTasksUpdate()
    } catch (error) {
      console.error('Child task creation error:', error)
      toast({
        variant: 'destructive',
        title: 'エラー',
        description: error instanceof Error ? error.message : '子タスクの作成に失敗しました',
      })
    }
  }

  const updateChildTask = async (data: CreateChildTaskForm) => {
    if (!editingTask) return

    try {
      const response = await fetch(`/api/tasks/child/${editingTask.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || '子タスクの更新に失敗しました')
      }

      toast({
        title: '更新完了',
        description: '子タスクを更新しました',
      })

      setShowEditDialog(false)
      setEditingTask(null)
      resetEdit()
      onTasksUpdate()
    } catch (error) {
      console.error('Child task update error:', error)
      toast({
        variant: 'destructive',
        title: 'エラー',
        description: error instanceof Error ? error.message : '子タスクの更新に失敗しました',
      })
    }
  }

  const deleteChildTask = async () => {
    if (!deletingTask) return

    try {
      const response = await fetch(`/api/tasks/child/${deletingTask.id}`, {
        method: 'DELETE',
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || '子タスクの削除に失敗しました')
      }

      toast({
        title: '削除完了',
        description: '子タスクを削除しました',
      })

      setShowDeleteDialog(false)
      setDeletingTask(null)
      onTasksUpdate()
    } catch (error) {
      console.error('Child task deletion error:', error)
      toast({
        variant: 'destructive',
        title: 'エラー',
        description: error instanceof Error ? error.message : '子タスクの削除に失敗しました',
      })
    }
  }

  const openEditDialog = (task: ChildTaskWithTodos) => {
    setEditingTask(task)
    setValueEdit('title', task.title)
    setValueEdit('description', task.description || '')
    setValueEdit('startDate', task.start_date || '')
    setValueEdit('endDate', task.end_date || '')
    setShowEditDialog(true)
  }

  const openDeleteDialog = (task: ChildTaskWithTodos) => {
    setDeletingTask(task)
    setShowDeleteDialog(true)
  }

  const fetchTodos = async (childTaskId: string) => {
    try {
      const response = await fetch(`/api/todos?childTaskId=${childTaskId}`)
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'TODOの取得に失敗しました')
      }

      setTaskTodos(prev => ({
        ...prev,
        [childTaskId]: data.todos,
      }))
    } catch (error) {
      console.error('Todos fetch error:', error)
      toast({
        variant: 'destructive',
        title: 'エラー',
        description: error instanceof Error ? error.message : 'TODOの取得に失敗しました',
      })
    }
  }

  const toggleTaskExpansion = async (taskId: string) => {
    const newExpanded = new Set(expandedTasks)
    if (newExpanded.has(taskId)) {
      newExpanded.delete(taskId)
    } else {
      newExpanded.add(taskId)
      // TODOをまだ取得していない場合は取得
      if (!taskTodos[taskId]) {
        await fetchTodos(taskId)
      }
    }
    setExpandedTasks(newExpanded)
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'text-green-600 bg-green-50'
      case 'in_progress':
        return 'text-blue-600 bg-blue-50'
      default:
        return 'text-gray-600 bg-gray-50'
    }
  }

  const getStatusText = (status: string) => {
    switch (status) {
      case 'completed':
        return '完了'
      case 'in_progress':
        return '進行中'
      default:
        return '未開始'
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="font-medium text-gray-900">子タスク</h4>
        <Button size="sm" variant="outline" onClick={() => setShowCreateForm(true)}>
          <Plus className="w-3 h-3 mr-1" />
          子タスク追加
        </Button>
      </div>

      {/* 子タスク作成フォーム */}
      {showCreateForm && (
        <Card>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit(createChildTask)} className="space-y-4">
              <div>
                <Label htmlFor="child-title">タイトル</Label>
                <Input
                  id="child-title"
                  placeholder="例: 画面設計"
                  {...register('title')}
                />
                {errors.title && (
                  <p className="text-sm text-red-600">{errors.title.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="child-description">説明</Label>
                <Textarea
                  id="child-description"
                  placeholder="工程の詳細説明"
                  {...register('description')}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="child-startDate">開始日</Label>
                  <Input
                    id="child-startDate"
                    type="date"
                    {...register('startDate')}
                  />
                </div>

                <div>
                  <Label htmlFor="child-endDate">終了予定日</Label>
                  <Input
                    id="child-endDate"
                    type="date"
                    {...register('endDate')}
                  />
                </div>
              </div>

              <div className="flex space-x-3">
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

      {/* 子タスク一覧 */}
      {childTasks.length === 0 ? (
        <p className="text-gray-500 text-sm py-4">まだ子タスクがありません</p>
      ) : (
        <div className="space-y-3">
          {childTasks.map((task) => (
            <Card key={task.id} className="border-l-4 border-l-blue-200">
              <CardContent className="py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3 flex-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleTaskExpansion(task.id)}
                      className="p-1"
                    >
                      {expandedTasks.has(task.id) ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </Button>
                    
                    <div className="flex-1">
                      <div className="flex items-center space-x-2">
                        <h5 className="font-medium text-gray-900">{task.title}</h5>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(task.status)}`}>
                          {getStatusText(task.status)}
                        </span>
                      </div>
                      
                      {task.description && (
                        <p className="text-sm text-gray-600 mt-1">{task.description}</p>
                      )}

                      {(task.start_date || task.end_date) && (
                        <div className="flex items-center space-x-2 text-xs text-gray-500 mt-1">
                          <Calendar className="w-3 h-3" />
                          <span>
                            {task.start_date && format(new Date(task.start_date), 'MM/dd', { locale: ja })}
                            {task.start_date && task.end_date && ' 〜 '}
                            {task.end_date && format(new Date(task.end_date), 'MM/dd', { locale: ja })}
                          </span>
                        </div>
                      )}

                      {/* 進捗バー */}
                      <div className="mt-2">
                        <div className="flex items-center space-x-2 text-xs text-gray-600">
                          <span>進捗: {task.progress_rate}%</span>
                          <span>TODO: {task.todo_count}件</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-1.5 mt-1">
                          <div
                            className="bg-blue-600 h-1.5 rounded-full transition-all duration-300"
                            style={{ width: `${task.progress_rate}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex space-x-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="p-2"
                      onClick={() => openEditDialog(task)}
                    >
                      <Edit className="w-3 h-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="p-2"
                      onClick={() => openDeleteDialog(task)}
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </div>

                {/* TODO一覧（展開時） */}
                {expandedTasks.has(task.id) && (
                  <div className="mt-4 pl-8 border-t pt-4">
                    <TodoList
                      childTaskId={task.id}
                      todos={taskTodos[task.id] || []}
                      onTodosUpdate={() => fetchTodos(task.id)}
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* 編集ダイアログ */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>子タスクを編集</DialogTitle>
            <DialogDescription>
              子タスクの情報を更新します
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitEdit(updateChildTask)} className="space-y-4">
            <div>
              <Label htmlFor="edit-child-title">タイトル</Label>
              <Input
                id="edit-child-title"
                placeholder="例: 画面設計"
                {...registerEdit('title')}
              />
              {editErrors.title && (
                <p className="text-sm text-red-600">{editErrors.title.message}</p>
              )}
            </div>

            <div>
              <Label htmlFor="edit-child-description">説明</Label>
              <Textarea
                id="edit-child-description"
                placeholder="工程の詳細説明"
                {...registerEdit('description')}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="edit-child-startDate">開始日</Label>
                <Input
                  id="edit-child-startDate"
                  type="date"
                  {...registerEdit('startDate')}
                />
              </div>

              <div>
                <Label htmlFor="edit-child-endDate">終了予定日</Label>
                <Input
                  id="edit-child-endDate"
                  type="date"
                  {...registerEdit('endDate')}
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
                  setEditingTask(null)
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
            <DialogTitle>子タスクを削除</DialogTitle>
            <DialogDescription>
              この操作は取り消せません。子タスク「{deletingTask?.title}」とそのTODOもすべて削除されます。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="destructive" onClick={deleteChildTask}>
              削除
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setShowDeleteDialog(false)
                setDeletingTask(null)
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