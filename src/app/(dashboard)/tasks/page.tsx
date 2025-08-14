'use client'

import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ja } from 'date-fns/locale'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/hooks/use-toast'
import { ParentTask, ChildTask } from '@/types'
import ChildTaskList from '@/components/features/ChildTaskList'
import { Plus, FolderOpen, Calendar, ChevronDown, ChevronRight, Edit, Trash2 } from 'lucide-react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

const createParentTaskSchema = z.object({
  title: z.string().min(1, 'タイトルを入力してください'),
  description: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
})

type CreateParentTaskForm = z.infer<typeof createParentTaskSchema>

interface ChildTaskWithTodos extends ChildTask {
  todos?: {
    id: string
    title: string
    status: string
    estimated_minutes: number
    actual_minutes?: number
    completion_rate: number
  }[]
  todo_count: number
}

interface ParentTaskWithChildren extends ParentTask {
  child_tasks?: ChildTaskWithTodos[]
  child_count: number
}

export default function TasksPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [parentTasks, setParentTasks] = useState<ParentTaskWithChildren[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(new Set())
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [editingTask, setEditingTask] = useState<ParentTaskWithChildren | null>(null)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [deletingTask, setDeletingTask] = useState<ParentTaskWithChildren | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<CreateParentTaskForm>({
    resolver: zodResolver(createParentTaskSchema),
  })

  const {
    register: registerEdit,
    handleSubmit: handleSubmitEdit,
    formState: { errors: editErrors },
    reset: resetEdit,
    setValue: setValueEdit,
  } = useForm<CreateParentTaskForm>({
    resolver: zodResolver(createParentTaskSchema),
  })

  useEffect(() => {
    if (user) {
      fetchParentTasks()
    }
  }, [user])

  const fetchParentTasks = async () => {
    try {
      const response = await fetch('/api/tasks/parent')
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'タスクの取得に失敗しました')
      }

      setParentTasks(data.tasks)
    } catch (error) {
      console.error('Tasks fetch error:', error)
      toast({
        variant: "destructive",
        title: "エラー",
        description: error instanceof Error ? error.message : "タスクの取得に失敗しました",
      })
    } finally {
      setLoading(false)
    }
  }

  const fetchChildTasks = async (parentTaskId: string) => {
    try {
      const response = await fetch(`/api/tasks/child?parentTaskId=${parentTaskId}`)
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || '子タスクの取得に失敗しました')
      }

      // 親タスクの子タスクリストを更新
      setParentTasks(prevTasks => 
        prevTasks.map(task => 
          task.id === parentTaskId 
            ? { ...task, child_tasks: data.tasks }
            : task
        )
      )
    } catch (error) {
      console.error('Child tasks fetch error:', error)
      toast({
        variant: "destructive",
        title: "エラー",
        description: error instanceof Error ? error.message : "子タスクの取得に失敗しました",
      })
    }
  }

  const createParentTask = async (data: CreateParentTaskForm) => {
    try {
      const response = await fetch('/api/tasks/parent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || '親タスクの作成に失敗しました')
      }

      toast({
        title: "作成完了",
        description: "親タスクを作成しました",
      })

      setShowCreateForm(false)
      reset()
      fetchParentTasks()
    } catch (error) {
      console.error('Parent task creation error:', error)
      toast({
        variant: "destructive",
        title: "エラー",
        description: error instanceof Error ? error.message : "親タスクの作成に失敗しました",
      })
    }
  }

  const updateParentTask = async (data: CreateParentTaskForm) => {
    if (!editingTask) return

    try {
      const response = await fetch(`/api/tasks/parent/${editingTask.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || '親タスクの更新に失敗しました')
      }

      toast({
        title: "更新完了",
        description: "親タスクを更新しました",
      })

      setShowEditDialog(false)
      setEditingTask(null)
      resetEdit()
      fetchParentTasks()
    } catch (error) {
      console.error('Parent task update error:', error)
      toast({
        variant: "destructive",
        title: "エラー",
        description: error instanceof Error ? error.message : "親タスクの更新に失敗しました",
      })
    }
  }

  const deleteParentTask = async () => {
    if (!deletingTask) return

    try {
      const response = await fetch(`/api/tasks/parent/${deletingTask.id}`, {
        method: 'DELETE',
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || '親タスクの削除に失敗しました')
      }

      toast({
        title: "削除完了",
        description: "親タスクを削除しました",
      })

      setShowDeleteDialog(false)
      setDeletingTask(null)
      fetchParentTasks()
    } catch (error) {
      console.error('Parent task deletion error:', error)
      toast({
        variant: "destructive",
        title: "エラー",
        description: error instanceof Error ? error.message : "親タスクの削除に失敗しました",
      })
    }
  }

  const openEditDialog = (task: ParentTaskWithChildren) => {
    setEditingTask(task)
    setValueEdit('title', task.title)
    setValueEdit('description', task.description || '')
    setValueEdit('startDate', task.start_date || '')
    setValueEdit('endDate', task.end_date || '')
    setShowEditDialog(true)
  }

  const openDeleteDialog = (task: ParentTaskWithChildren) => {
    setDeletingTask(task)
    setShowDeleteDialog(true)
  }

  const toggleTaskExpansion = async (taskId: string) => {
    const newExpanded = new Set(expandedTasks)
    if (newExpanded.has(taskId)) {
      newExpanded.delete(taskId)
    } else {
      newExpanded.add(taskId)
      // 子タスクをまだ取得していない場合は取得
      const task = parentTasks.find(t => t.id === taskId)
      if (task && !task.child_tasks) {
        await fetchChildTasks(taskId)
      }
    }
    setExpandedTasks(newExpanded)
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'text-green-600 bg-green-50'
      case 'archived':
        return 'text-gray-600 bg-gray-50'
      default:
        return 'text-blue-600 bg-blue-50'
    }
  }

  const getStatusText = (status: string) => {
    switch (status) {
      case 'completed':
        return '完了'
      case 'archived':
        return 'アーカイブ'
      default:
        return '進行中'
    }
  }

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
            タスク管理
          </h1>
          <p className="text-gray-600">
            プロジェクトとタスクを3階層で管理
          </p>
        </div>
        <Button onClick={() => setShowCreateForm(true)}>
          <Plus className="w-4 h-4 mr-2" />
          親タスク作成
        </Button>
      </div>

      {/* 親タスク作成フォーム */}
      {showCreateForm && (
        <Card>
          <CardHeader>
            <CardTitle>新しい親タスク</CardTitle>
            <CardDescription>
              プロジェクトや大きな作業単位を作成します
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(createParentTask)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <Label htmlFor="title">タイトル</Label>
                  <Input
                    id="title"
                    placeholder="例: Webサイトリニューアル"
                    {...register('title')}
                  />
                  {errors.title && (
                    <p className="text-sm text-red-600">{errors.title.message}</p>
                  )}
                </div>

                <div className="md:col-span-2">
                  <Label htmlFor="description">説明</Label>
                  <Input
                    id="description"
                    placeholder="プロジェクトの詳細説明"
                    {...register('description')}
                  />
                </div>

                <div>
                  <Label htmlFor="startDate">開始日</Label>
                  <Input
                    id="startDate"
                    type="date"
                    {...register('startDate')}
                  />
                </div>

                <div>
                  <Label htmlFor="endDate">終了予定日</Label>
                  <Input
                    id="endDate"
                    type="date"
                    {...register('endDate')}
                  />
                </div>
              </div>

              <div className="flex space-x-3">
                <Button type="submit">
                  作成
                </Button>
                <Button
                  type="button"
                  variant="outline"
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

      {/* 親タスク一覧 */}
      <div className="space-y-4">
        {parentTasks.length === 0 ? (
          <Card>
            <CardContent className="text-center py-8">
              <FolderOpen className="mx-auto h-12 w-12 text-gray-400" />
              <p className="mt-2 text-gray-500">まだタスクがありません</p>
              <Button
                className="mt-4"
                onClick={() => setShowCreateForm(true)}
              >
                最初のタスクを作成
              </Button>
            </CardContent>
          </Card>
        ) : (
          parentTasks.map((task) => (
            <Card key={task.id} className="overflow-hidden">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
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
                    <div>
                      <CardTitle className="text-lg">
                        {task.title}
                      </CardTitle>
                      {task.description && (
                        <CardDescription className="mt-1">
                          {task.description}
                        </CardDescription>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(task.status)}`}>
                      {getStatusText(task.status)}
                    </span>
                    <div className="text-right text-sm text-gray-500">
                      <div>進捗: {task.progress_rate}%</div>
                      <div>子タスク: {task.child_count}件</div>
                    </div>
                    <div className="flex space-x-1">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="p-2"
                        onClick={() => openEditDialog(task)}
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="p-2"
                        onClick={() => openDeleteDialog(task)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </div>

                {/* 期間情報 */}
                {(task.start_date || task.end_date) && (
                  <div className="flex items-center space-x-4 text-sm text-gray-500 mt-2">
                    <Calendar className="w-4 h-4" />
                    <span>
                      {task.start_date && format(new Date(task.start_date), 'yyyy/MM/dd', { locale: ja })}
                      {task.start_date && task.end_date && ' 〜 '}
                      {task.end_date && format(new Date(task.end_date), 'yyyy/MM/dd', { locale: ja })}
                    </span>
                  </div>
                )}

                {/* 進捗バー */}
                <div className="mt-2">
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${task.progress_rate}%` }}
                    />
                  </div>
                </div>
              </CardHeader>

              {/* 子タスク一覧（展開時） */}
              {expandedTasks.has(task.id) && (
                <CardContent className="pt-0">
                  <div className="border-t pt-4">
                    <ChildTaskList
                      parentTaskId={task.id}
                      childTasks={task.child_tasks || []}
                      onTasksUpdate={() => fetchChildTasks(task.id)}
                    />
                  </div>
                </CardContent>
              )}
            </Card>
          ))
        )}
      </div>

      {/* 編集ダイアログ */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>親タスクを編集</DialogTitle>
            <DialogDescription>
              タスクの情報を更新します
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitEdit(updateParentTask)} className="space-y-4">
            <div>
              <Label htmlFor="edit-title">タイトル</Label>
              <Input
                id="edit-title"
                placeholder="例: Webサイトリニューアル"
                {...registerEdit('title')}
              />
              {editErrors.title && (
                <p className="text-sm text-red-600">{editErrors.title.message}</p>
              )}
            </div>

            <div>
              <Label htmlFor="edit-description">説明</Label>
              <Textarea
                id="edit-description"
                placeholder="プロジェクトの詳細説明"
                {...registerEdit('description')}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="edit-startDate">開始日</Label>
                <Input
                  id="edit-startDate"
                  type="date"
                  {...registerEdit('startDate')}
                />
              </div>

              <div>
                <Label htmlFor="edit-endDate">終了予定日</Label>
                <Input
                  id="edit-endDate"
                  type="date"
                  {...registerEdit('endDate')}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="submit">
                更新
              </Button>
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
            <DialogTitle>親タスクを削除</DialogTitle>
            <DialogDescription>
              この操作は取り消せません。タスク「{deletingTask?.title}」とその子タスク、TODOもすべて削除されます。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="destructive"
              onClick={deleteParentTask}
            >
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