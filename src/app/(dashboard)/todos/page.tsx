'use client'

import { useEffect, useState } from 'react'
import { format, startOfWeek, endOfWeek, addDays, isSameDay } from 'date-fns'
import { ja } from 'date-fns/locale'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/hooks/use-toast'
import { Todo } from '@/types'
import { Calendar, Clock, ChevronLeft, ChevronRight } from 'lucide-react'
import TodoList from '@/components/features/TodoList'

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

interface TodoSummary {
  totalPlannedMinutes: number
  totalActualMinutes: number
  completionRate: number
}

export default function TodosPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [selectedDate, setSelectedDate] = useState(new Date())
  const [todos, setTodos] = useState<TodoWithTask[]>([])
  const [summary, setSummary] = useState<TodoSummary>({
    totalPlannedMinutes: 0,
    totalActualMinutes: 0,
    completionRate: 0,
  })
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day')

  useEffect(() => {
    if (user) {
      fetchTodos()
    }
  }, [user, selectedDate, viewMode])

  const fetchTodos = async () => {
    try {
      let url = '/api/todos'
      if (viewMode === 'day') {
        url += `?date=${format(selectedDate, 'yyyy-MM-dd')}`
      } else {
        // 週表示の場合は週の範囲で個別に取得
        const start = startOfWeek(selectedDate)
        const promises = []
        
        for (let i = 0; i < 7; i++) {
          const date = addDays(start, i)
          const dateStr = format(date, 'yyyy-MM-dd')
          promises.push(fetch(`/api/todos?date=${dateStr}`).then(res => res.json()))
        }
        
        const results = await Promise.all(promises)
        const allTodos = results.flatMap(result => result.todos || [])
        const totalPlanned = results.reduce((sum, result) => sum + (result.summary?.totalPlannedMinutes || 0), 0)
        const totalActual = results.reduce((sum, result) => sum + (result.summary?.totalActualMinutes || 0), 0)
        const completedCount = allTodos.filter(todo => todo.status === 'completed').length
        const completionRate = allTodos.length > 0 ? Math.round((completedCount / allTodos.length) * 100) : 0
        
        setTodos(allTodos)
        setSummary({
          totalPlannedMinutes: totalPlanned,
          totalActualMinutes: totalActual,
          completionRate,
        })
        return
      }
      
      const response = await fetch(url)
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'TODOの取得に失敗しました')
      }

      setTodos(data.todos)
      setSummary(data.summary)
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

  const navigateDate = (direction: 'prev' | 'next') => {
    if (viewMode === 'day') {
      setSelectedDate(prev => addDays(prev, direction === 'next' ? 1 : -1))
    } else {
      setSelectedDate(prev => addDays(prev, direction === 'next' ? 7 : -7))
    }
  }

  const goToToday = () => {
    setSelectedDate(new Date())
  }

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    if (hours > 0) {
      return `${hours}時間${mins > 0 ? mins + '分' : ''}`
    }
    return `${mins}分`
  }

  const getDateRangeText = () => {
    if (viewMode === 'day') {
      return format(selectedDate, 'yyyy年MM月dd日(E)', { locale: ja })
    } else {
      const start = startOfWeek(selectedDate)
      const end = endOfWeek(selectedDate)
      return `${format(start, 'MM/dd', { locale: ja })} - ${format(end, 'MM/dd', { locale: ja })}`
    }
  }

  const groupTodosByDate = () => {
    if (viewMode === 'day') {
      return { [format(selectedDate, 'yyyy-MM-dd')]: todos }
    } else {
      const grouped: Record<string, TodoWithTask[]> = {}
      const start = startOfWeek(selectedDate)
      
      for (let i = 0; i < 7; i++) {
        const date = addDays(start, i)
        const dateKey = format(date, 'yyyy-MM-dd')
        grouped[dateKey] = todos.filter(todo => todo.scheduled_date === dateKey)
      }
      
      return grouped
    }
  }

  const getCompletedTodosCount = (todos: TodoWithTask[]) => {
    return todos.filter(todo => todo.status === 'completed').length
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

  const groupedTodos = groupTodosByDate()

  return (
    <div className="space-y-6">
      {/* ヘッダー */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            TODO管理
          </h1>
          <p className="text-gray-600">
            日付別のTODO管理と進捗追跡
          </p>
        </div>
        <div className="flex space-x-2">
          <Button
            variant={viewMode === 'day' ? 'default' : 'outline'}
            onClick={() => setViewMode('day')}
          >
            日表示
          </Button>
          <Button
            variant={viewMode === 'week' ? 'default' : 'outline'}
            onClick={() => setViewMode('week')}
          >
            週表示
          </Button>
        </div>
      </div>

      {/* 日付ナビゲーション */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <Button variant="outline" size="sm" onClick={() => navigateDate('prev')}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
              
              <div className="flex items-center space-x-2">
                <Calendar className="w-5 h-5 text-gray-500" />
                <h2 className="text-xl font-semibold">{getDateRangeText()}</h2>
              </div>
              
              <Button variant="outline" size="sm" onClick={() => navigateDate('next')}>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
            
            <Button variant="outline" onClick={goToToday}>
              今日
            </Button>
          </div>
        </CardHeader>
      </Card>

      {/* サマリー */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <Clock className="w-5 h-5 text-blue-600" />
              <div>
                <p className="text-sm text-gray-600">予定時間</p>
                <p className="text-2xl font-bold text-gray-900">
                  {formatDuration(summary.totalPlannedMinutes)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <Clock className="w-5 h-5 text-green-600" />
              <div>
                <p className="text-sm text-gray-600">実績時間</p>
                <p className="text-2xl font-bold text-gray-900">
                  {formatDuration(summary.totalActualMinutes)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <div className="w-5 h-5 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold">
                %
              </div>
              <div>
                <p className="text-sm text-gray-600">完了率</p>
                <p className="text-2xl font-bold text-gray-900">
                  {summary.completionRate}%
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* TODO一覧 */}
      <div className="space-y-4">
        {viewMode === 'day' ? (
          // 日表示
          <Card>
            <CardHeader>
              <CardTitle>
                {format(selectedDate, 'MM月dd日(E)', { locale: ja })}のTODO
              </CardTitle>
              <CardDescription>
                {todos.length}件のTODO（完了: {getCompletedTodosCount(todos)}件）
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TodoList
                todos={todos}
                onTodosUpdate={fetchTodos}
                showCreateForm={false}
              />
            </CardContent>
          </Card>
        ) : (
          // 週表示
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {Object.entries(groupedTodos).map(([dateKey, dayTodos]) => {
              const date = new Date(dateKey)
              const isToday = isSameDay(date, new Date())
              
              return (
                <Card key={dateKey} className={isToday ? 'ring-2 ring-blue-500' : ''}>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg">
                      {format(date, 'MM/dd(E)', { locale: ja })}
                      {isToday && <span className="ml-2 text-sm text-blue-600">今日</span>}
                    </CardTitle>
                    <CardDescription>
                      {dayTodos.length}件のTODO（完了: {getCompletedTodosCount(dayTodos)}件）
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <TodoList
                      todos={dayTodos}
                      onTodosUpdate={fetchTodos}
                      showCreateForm={false}
                    />
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}