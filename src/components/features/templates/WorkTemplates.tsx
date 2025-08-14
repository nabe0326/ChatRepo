'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { 
  Code2, 
  Users, 
  FileSearch, 
  Bug, 
  Calendar, 
  Zap, 
  Clock,
  Star,
  Plus
} from 'lucide-react'

interface WorkTemplate {
  id: string
  title: string
  category: string
  description: string
  estimatedMinutes: number
  icon: React.ComponentType<{ className?: string }>
  isFrequent?: boolean
  isCustom?: boolean
}

interface WorkTemplatesProps {
  onTemplateSelect: (template: WorkTemplate) => void
  userPatterns?: Array<{
    taskTitle: string
    category: string
    averageTime: number
    frequency: number
  }>
  className?: string
}

const DEFAULT_TEMPLATES: WorkTemplate[] = [
  {
    id: 'development',
    title: '開発・実装作業',
    category: 'development',
    description: 'API実装、機能開発、コーディング等',
    estimatedMinutes: 180,
    icon: Code2
  },
  {
    id: 'meeting',
    title: 'チーム会議',
    category: 'meeting',
    description: '定例会議、企画会議、進捗共有',
    estimatedMinutes: 60,
    icon: Users
  },
  {
    id: 'review',
    title: 'コードレビュー',
    category: 'review',
    description: 'プルリクエスト確認、コード査読',
    estimatedMinutes: 45,
    icon: FileSearch
  },
  {
    id: 'bug_fix',
    title: 'バグ修正',
    category: 'bug_fix',
    description: '不具合対応、緊急修正',
    estimatedMinutes: 90,
    icon: Bug
  },
  {
    id: 'planning',
    title: '企画・設計',
    category: 'planning',
    description: '要件整理、技術設計、仕様検討',
    estimatedMinutes: 120,
    icon: Calendar
  },
  {
    id: 'urgent',
    title: '緊急対応',
    category: 'urgent',
    description: '突発的な問い合わせ、障害対応',
    estimatedMinutes: 60,
    icon: Zap
  }
]

export function WorkTemplates({ 
  onTemplateSelect, 
  userPatterns = [],
  className 
}: WorkTemplatesProps) {
  const [templates, setTemplates] = useState<WorkTemplate[]>(DEFAULT_TEMPLATES)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [showCustom, setShowCustom] = useState(false)

  useEffect(() => {
    // Generate templates from user patterns
    const customTemplates: WorkTemplate[] = userPatterns
      .filter(pattern => pattern.frequency >= 3) // Only frequent patterns
      .slice(0, 5) // Limit to top 5
      .map((pattern, index) => ({
        id: `custom_${index}`,
        title: pattern.taskTitle,
        category: pattern.category,
        description: `頻度: ${pattern.frequency}回`,
        estimatedMinutes: Math.round(pattern.averageTime),
        icon: getIconForCategory(pattern.category),
        isFrequent: true,
        isCustom: true
      }))

    setTemplates([...DEFAULT_TEMPLATES, ...customTemplates])
  }, [userPatterns])

  const getIconForCategory = (category: string) => {
    switch (category) {
      case 'development': return Code2
      case 'meeting': return Users
      case 'review': return FileSearch
      case 'bug_fix': return Bug
      case 'planning': return Calendar
      case 'testing': return FileSearch
      default: return Clock
    }
  }

  const handleTemplateClick = (template: WorkTemplate) => {
    onTemplateSelect(template)
  }

  const categories = [...new Set(templates.map(t => t.category))]
  const filteredTemplates = selectedCategory 
    ? templates.filter(t => t.category === selectedCategory)
    : templates

  const frequentTemplates = templates.filter(t => t.isFrequent)
  const defaultTemplates = templates.filter(t => !t.isFrequent && !t.isCustom)

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" />
          作業テンプレート
        </CardTitle>
        <div className="text-sm text-gray-600">
          よく使う作業パターンから選択して、素早く日報を作成
        </div>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* Category filters */}
        <div className="flex flex-wrap gap-2">
          <Button
            variant={selectedCategory === null ? 'default' : 'outline'}
            size="sm"
            onClick={() => setSelectedCategory(null)}
          >
            全て
          </Button>
          {categories.map(category => (
            <Button
              key={category}
              variant={selectedCategory === category ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSelectedCategory(category)}
            >
              {getCategoryLabel(category)}
            </Button>
          ))}
        </div>

        {/* Frequent patterns section */}
        {frequentTemplates.length > 0 && selectedCategory === null && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <Star className="h-4 w-4 text-yellow-500" />
              よく使うパターン
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {frequentTemplates.map(template => (
                <TemplateCard
                  key={template.id}
                  template={template}
                  onClick={() => handleTemplateClick(template)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Default templates section */}
        <div className="space-y-3">
          {selectedCategory === null && (
            <div className="text-sm font-medium text-gray-700">
              基本テンプレート
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(selectedCategory ? filteredTemplates : defaultTemplates).map(template => (
              <TemplateCard
                key={template.id}
                template={template}
                onClick={() => handleTemplateClick(template)}
              />
            ))}
          </div>
        </div>

        {/* Quick actions */}
        <div className="pt-4 border-t">
          <div className="text-xs text-gray-500 text-center">
            💡 テンプレートを選択すると、推定時間と共に入力されます
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

interface TemplateCardProps {
  template: WorkTemplate
  onClick: () => void
}

function TemplateCard({ template, onClick }: TemplateCardProps) {
  const Icon = template.icon

  return (
    <Button
      variant="outline"
      onClick={onClick}
      className="h-auto p-4 flex flex-col items-start text-left hover:bg-gray-50 transition-colors"
    >
      <div className="flex items-start justify-between w-full mb-2">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-blue-600" />
          <span className="font-medium text-sm">{template.title}</span>
        </div>
        {template.isFrequent && (
          <Star className="h-3 w-3 text-yellow-500 fill-current" />
        )}
      </div>
      
      <div className="text-xs text-gray-600 mb-2 w-full">
        {template.description}
      </div>
      
      <div className="flex items-center justify-between w-full">
        <Badge variant="secondary" className="text-xs">
          {getCategoryLabel(template.category)}
        </Badge>
        <span className="text-xs text-gray-500">
          {Math.floor(template.estimatedMinutes / 60) > 0 
            ? `${Math.floor(template.estimatedMinutes / 60)}時間${template.estimatedMinutes % 60 > 0 ? `${template.estimatedMinutes % 60}分` : ''}`
            : `${template.estimatedMinutes}分`
          }
        </span>
      </div>
    </Button>
  )
}

function getCategoryLabel(category: string): string {
  switch (category) {
    case 'development': return '開発'
    case 'meeting': return '会議'
    case 'review': return 'レビュー'
    case 'bug_fix': return 'バグ修正'
    case 'planning': return '企画'
    case 'testing': return 'テスト'
    case 'urgent': return '緊急'
    default: return 'その他'
  }
}