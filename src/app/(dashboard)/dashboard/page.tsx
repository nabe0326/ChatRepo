'use client'

import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ja } from 'date-fns/locale'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/hooks/use-toast'
import { createClient } from '@/lib/supabase/client'
import { TodoWithTask } from '@/types'
import { CheckCircle, Clock, Plus, TrendingUp, AlertCircle } from 'lucide-react'
import Link from 'next/link'

interface DashboardData {
  todayTodos: TodoWithTask[]
  summary: {
    totalPlannedMinutes: number
    totalActualMinutes: number
    completedCount: number
    totalCount: number
    completionRate: number
  }
}

export default function DashboardPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  const today = new Date()
  const todayStr = format(today, 'yyyy-MM-dd')

  useEffect(() => {
    if (user) {
      fetchDashboardData()
    }
  }, [user])

  const fetchDashboardData = async () => {
    try {
      // 今日のTODOを取得
      const { data: todos, error: todosError } = await supabase
        .from('todos')
        .select(`
          *,
          child_task:child_tasks (
            *,
            parent_task:parent_tasks (*)
          )
        `)
        .eq('user_id', user!.id)
        .eq('scheduled_date', todayStr)
        .order('sort_order')

      if (todosError) {
        console.error('Error fetching todos:', todosError)
        toast({
          variant: "destructive",
          title: "エラー",
          description: "TODOの取得に失敗しました",
        })
        return
      }

      const todayTodos = todos || []

      // サマリー計算
      const totalPlannedMinutes = todayTodos.reduce((sum, todo) => sum + todo.estimated_minutes, 0)
      const totalActualMinutes = todayTodos.reduce((sum, todo) => sum + (todo.actual_minutes || 0), 0)
      const completedCount = todayTodos.filter(todo => todo.status === 'completed').length
      const totalCount = todayTodos.length
      const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0

      setData({
        todayTodos,
        summary: {
          totalPlannedMinutes,
          totalActualMinutes,
          completedCount,
          totalCount,
          completionRate,
        },
      })
    } catch (error) {
      console.error('Dashboard fetch error:', error)
      toast({
        variant: "destructive",
        title: "エラー",
        description: "ダッシュボード情報の取得に失敗しました",
      })
    } finally {
      setLoading(false)
    }
  }

  const updateTodoStatus = async (todoId: string, status: string) => {
    try {
      const { error } = await supabase
        .from('todos')
        .update({ 
          status,
          completion_rate: status === 'completed' ? 100 : status === 'in_progress' ? 50 : 0
        })
        .eq('id', todoId)

      if (error) {
        console.error('Error updating todo:', error)
        toast({
          variant: "destructive",
          title: "エラー",
          description: "TODOの更新に失敗しました",
        })
        return
      }

      // データを再取得
      fetchDashboardData()
      
      toast({
        title: "更新完了",
        description: "TODOのステータスを更新しました",
      })
    } catch (error) {
      console.error('Todo update error:', error)
      toast({
        variant: "destructive",
        title: "エラー",
        description: "予期しないエラーが発生しました",
      })
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'text-green-600 bg-green-50'
      case 'in_progress':
        return 'text-yellow-600 bg-yellow-50'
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
        return '進行中'
      case 'cancelled':
        return 'キャンセル'
      default:
        return '未開始'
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
            ダッシュボード
          </h1>
          <p className="text-gray-600">
            {format(today, 'yyyy年M月d日(E)', { locale: ja })}
          </p>
        </div>
        <div className="flex space-x-3">
          <Button asChild>
            <Link href="/tasks">
              <Plus className="w-4 h-4 mr-2" />
              タスク作成
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/reports/new">
              日報作成
            </Link>
          </Button>
        </div>
      </div>

      {/* サマリーカード */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">今日のTODO</CardTitle>
            <CheckCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {data?.summary.completedCount || 0}/{data?.summary.totalCount || 0}
            </div>
            <p className="text-xs text-muted-foreground">
              完了率 {data?.summary.completionRate || 0}%
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">予定時間</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.round((data?.summary.totalPlannedMinutes || 0) / 60 * 10) / 10}h
            </div>
            <p className="text-xs text-muted-foreground">
              {data?.summary.totalPlannedMinutes || 0}分
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">実績時間</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.round((data?.summary.totalActualMinutes || 0) / 60 * 10) / 10}h
            </div>
            <p className="text-xs text-muted-foreground">
              {data?.summary.totalActualMinutes || 0}分
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">効率</CardTitle>
            <AlertCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {data?.summary.totalPlannedMinutes && data?.summary.totalActualMinutes
                ? Math.round((data.summary.totalPlannedMinutes / data.summary.totalActualMinutes) * 100)
                : 0}%
            </div>
            <p className="text-xs text-muted-foreground">
              予定対実績比
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 今日のTODO一覧 */}
      <Card>
        <CardHeader>
          <CardTitle>今日のTODO</CardTitle>
          <CardDescription>
            本日予定されているタスク一覧
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data?.todayTodos.length === 0 ? (
            <div className="text-center py-8">
              <Clock className="mx-auto h-12 w-12 text-gray-400" />
              <p className="mt-2 text-gray-500">今日のTODOはありません</p>
              <Button asChild className="mt-4">
                <Link href="/tasks">
                  最初のタスクを作成
                </Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {data?.todayTodos.map((todo) => (
                <div
                  key={todo.id}
                  className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50"
                >
                  <div className="flex-1">
                    <div className="flex items-center space-x-3">
                      <h3 className="font-medium text-gray-900">
                        {todo.title}
                      </h3>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(todo.status)}`}>
                        {getStatusText(todo.status)}
                      </span>
                    </div>
                    <p className="text-sm text-gray-500 mt-1">
                      {todo.child_task.parent_task.title} → {todo.child_task.title}
                    </p>
                    <p className="text-xs text-gray-400">
                      予定: {todo.estimated_minutes}分
                      {todo.actual_minutes && ` / 実績: ${todo.actual_minutes}分`}
                    </p>
                  </div>
                  
                  <div className="flex space-x-2">
                    {todo.status !== 'completed' && (
                      <>
                        {todo.status === 'pending' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => updateTodoStatus(todo.id, 'in_progress')}
                          >
                            開始
                          </Button>
                        )}
                        <Button
                          size="sm"
                          onClick={() => updateTodoStatus(todo.id, 'completed')}
                        >
                          完了
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}