'use client'

import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ja } from 'date-fns/locale'
import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/hooks/use-toast'
import { Plus, FileText, Calendar, Clock, TrendingUp } from 'lucide-react'

interface DailyReport {
  id: string
  report_date: string
  mood_score?: number
  challenges?: string
  tomorrow_plan?: string
  total_planned_minutes: number
  total_actual_minutes: number
  completion_rate: number
  created_at: string
  updated_at: string
}

export default function ReportsPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [reports, setReports] = useState<DailyReport[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (user) {
      fetchReports()
    }
  }, [user])

  const fetchReports = async () => {
    try {
      const response = await fetch('/api/reports?limit=30') // 直近30件
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || '日報の取得に失敗しました')
      }

      setReports(data.reports)
    } catch (error) {
      console.error('Reports fetch error:', error)
      toast({
        variant: "destructive",
        title: "エラー",
        description: error instanceof Error ? error.message : "日報の取得に失敗しました",
      })
    } finally {
      setLoading(false)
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

  const getMoodEmoji = (score?: number) => {
    switch (score) {
      case 5: return '😄'
      case 4: return '😊'
      case 3: return '😐'
      case 2: return '😟'
      case 1: return '😢'
      default: return '―'
    }
  }

  const getCompletionColor = (rate: number) => {
    if (rate >= 80) return 'text-green-600 bg-green-50'
    if (rate >= 60) return 'text-blue-600 bg-blue-50'
    if (rate >= 40) return 'text-yellow-600 bg-yellow-50'
    return 'text-red-600 bg-red-50'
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
            日報管理
          </h1>
          <p className="text-gray-600">
            日々の作業記録と振り返り
          </p>
        </div>
        <Button asChild>
          <Link href="/reports/new">
            <Plus className="w-4 h-4 mr-2" />
            新しい日報
          </Link>
        </Button>
      </div>

      {/* サマリー */}
      {reports.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <FileText className="w-5 h-5 text-blue-600" />
                <div>
                  <p className="text-sm text-gray-600">総日報数</p>
                  <p className="text-2xl font-bold text-gray-900">{reports.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <Clock className="w-5 h-5 text-green-600" />
                <div>
                  <p className="text-sm text-gray-600">平均作業時間</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {formatDuration(
                      Math.round(reports.reduce((sum, r) => sum + r.total_actual_minutes, 0) / reports.length)
                    )}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <TrendingUp className="w-5 h-5 text-purple-600" />
                <div>
                  <p className="text-sm text-gray-600">平均完了率</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {Math.round(reports.reduce((sum, r) => sum + r.completion_rate, 0) / reports.length)}%
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <div className="w-5 h-5 text-yellow-600 text-lg">😊</div>
                <div>
                  <p className="text-sm text-gray-600">平均気分</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {reports.filter(r => r.mood_score).length > 0 
                      ? (reports.reduce((sum, r) => sum + (r.mood_score || 0), 0) / reports.filter(r => r.mood_score).length).toFixed(1)
                      : '―'
                    }
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* 日報一覧 */}
      <div className="space-y-4">
        {reports.length === 0 ? (
          <Card>
            <CardContent className="text-center py-8">
              <FileText className="mx-auto h-12 w-12 text-gray-400" />
              <p className="mt-2 text-gray-500">まだ日報がありません</p>
              <Button className="mt-4" asChild>
                <Link href="/reports/new">
                  最初の日報を作成
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          reports.map((report) => (
            <Card key={report.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-4">
                    <Calendar className="w-5 h-5 text-gray-500" />
                    <div>
                      <CardTitle className="text-lg">
                        {format(new Date(report.report_date), 'yyyy年MM月dd日(E)', { locale: ja })}
                      </CardTitle>
                      <CardDescription>
                        作成: {format(new Date(report.created_at), 'HH:mm', { locale: ja })}
                      </CardDescription>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-4">
                    <div className="text-right text-sm">
                      <div className="flex items-center space-x-2">
                        <span>気分:</span>
                        <span className="text-lg">{getMoodEmoji(report.mood_score)}</span>
                      </div>
                    </div>
                    
                    <div className="text-right text-sm">
                      <div className="text-gray-600">完了率</div>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getCompletionColor(report.completion_rate)}`}>
                        {report.completion_rate}%
                      </span>
                    </div>
                  </div>
                </div>
              </CardHeader>

              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  <div className="text-sm">
                    <div className="text-gray-600">予定時間</div>
                    <div className="font-medium">{formatDuration(report.total_planned_minutes)}</div>
                  </div>
                  
                  <div className="text-sm">
                    <div className="text-gray-600">実績時間</div>
                    <div className="font-medium">{formatDuration(report.total_actual_minutes)}</div>
                  </div>
                  
                  <div className="text-sm">
                    <div className="text-gray-600">効率</div>
                    <div className="font-medium">
                      {report.total_planned_minutes > 0 
                        ? Math.round((report.total_actual_minutes / report.total_planned_minutes) * 100)
                        : 0
                      }%
                    </div>
                  </div>
                </div>

                {report.challenges && (
                  <div className="mb-3">
                    <div className="text-sm text-gray-600">課題・困ったこと</div>
                    <div className="text-sm mt-1 p-2 bg-gray-50 rounded">
                      {report.challenges}
                    </div>
                  </div>
                )}

                {report.tomorrow_plan && (
                  <div className="mb-3">
                    <div className="text-sm text-gray-600">翌日の予定</div>
                    <div className="text-sm mt-1 p-2 bg-blue-50 rounded">
                      {report.tomorrow_plan}
                    </div>
                  </div>
                )}

                <div className="flex justify-end space-x-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/reports/${report.report_date}`}>
                      詳細を見る
                    </Link>
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/reports/${report.report_date}/edit`}>
                      編集
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}