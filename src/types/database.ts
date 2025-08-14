export type Database = {
  public: {
    Tables: {
      users: {
        Row: {
          id: string
          email: string
          name: string
          avatar_url: string | null
          role: 'member' | 'manager' | 'admin'
          slack_user_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          email: string
          name: string
          avatar_url?: string | null
          role?: 'member' | 'manager' | 'admin'
          slack_user_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          name?: string
          avatar_url?: string | null
          role?: 'member' | 'manager' | 'admin'
          slack_user_id?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      parent_tasks: {
        Row: {
          id: string
          user_id: string
          title: string
          description: string | null
          status: 'active' | 'completed' | 'archived'
          start_date: string | null
          end_date: string | null
          progress_rate: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          description?: string | null
          status?: 'active' | 'completed' | 'archived'
          start_date?: string | null
          end_date?: string | null
          progress_rate?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          description?: string | null
          status?: 'active' | 'completed' | 'archived'
          start_date?: string | null
          end_date?: string | null
          progress_rate?: number
          created_at?: string
          updated_at?: string
        }
      }
      child_tasks: {
        Row: {
          id: string
          parent_task_id: string
          title: string
          description: string | null
          status: 'todo' | 'in_progress' | 'completed'
          start_date: string | null
          end_date: string | null
          progress_rate: number
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          parent_task_id: string
          title: string
          description?: string | null
          status?: 'todo' | 'in_progress' | 'completed'
          start_date?: string | null
          end_date?: string | null
          progress_rate?: number
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          parent_task_id?: string
          title?: string
          description?: string | null
          status?: 'todo' | 'in_progress' | 'completed'
          start_date?: string | null
          end_date?: string | null
          progress_rate?: number
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
      }
      todos: {
        Row: {
          id: string
          child_task_id: string
          user_id: string
          title: string
          description: string | null
          scheduled_date: string
          estimated_minutes: number
          actual_minutes: number | null
          status: 'pending' | 'in_progress' | 'completed' | 'cancelled'
          completion_rate: number
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          child_task_id: string
          user_id: string
          title: string
          description?: string | null
          scheduled_date: string
          estimated_minutes?: number
          actual_minutes?: number | null
          status?: 'pending' | 'in_progress' | 'completed' | 'cancelled'
          completion_rate?: number
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          child_task_id?: string
          user_id?: string
          title?: string
          description?: string | null
          scheduled_date?: string
          estimated_minutes?: number
          actual_minutes?: number | null
          status?: 'pending' | 'in_progress' | 'completed' | 'cancelled'
          completion_rate?: number
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
      }
      daily_reports: {
        Row: {
          id: string
          user_id: string
          report_date: string
          mood_score: number | null
          challenges: string | null
          tomorrow_plan: string | null
          ai_summary: string | null
          total_planned_minutes: number
          total_actual_minutes: number
          completion_rate: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          report_date: string
          mood_score?: number | null
          challenges?: string | null
          tomorrow_plan?: string | null
          ai_summary?: string | null
          total_planned_minutes?: number
          total_actual_minutes?: number
          completion_rate?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          report_date?: string
          mood_score?: number | null
          challenges?: string | null
          tomorrow_plan?: string | null
          ai_summary?: string | null
          total_planned_minutes?: number
          total_actual_minutes?: number
          completion_rate?: number
          created_at?: string
          updated_at?: string
        }
      }
      daily_report_todos: {
        Row: {
          id: string
          daily_report_id: string
          todo_id: string
          status: 'completed' | 'partial' | 'cancelled'
          actual_minutes: number
          completion_rate: number
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          daily_report_id: string
          todo_id: string
          status: 'completed' | 'partial' | 'cancelled'
          actual_minutes: number
          completion_rate?: number
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          daily_report_id?: string
          todo_id?: string
          status?: 'completed' | 'partial' | 'cancelled'
          actual_minutes?: number
          completion_rate?: number
          notes?: string | null
          created_at?: string
        }
      }
      urgent_tasks: {
        Row: {
          id: string
          daily_report_id: string
          user_id: string
          title: string
          description: string | null
          spent_minutes: number
          category: 'meeting' | 'support' | 'bug_fix' | 'other'
          converted_to_task_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          daily_report_id: string
          user_id: string
          title: string
          description?: string | null
          spent_minutes: number
          category: 'meeting' | 'support' | 'bug_fix' | 'other'
          converted_to_task_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          daily_report_id?: string
          user_id?: string
          title?: string
          description?: string | null
          spent_minutes?: number
          category?: 'meeting' | 'support' | 'bug_fix' | 'other'
          converted_to_task_id?: string | null
          created_at?: string
        }
      }
      ai_conversations: {
        Row: {
          id: string
          user_id: string
          daily_report_id: string | null
          conversation_type: 'report_creation' | 'todo_suggestion'
          messages: any[]
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          daily_report_id?: string | null
          conversation_type: 'report_creation' | 'todo_suggestion'
          messages?: any[]
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          daily_report_id?: string | null
          conversation_type?: 'report_creation' | 'todo_suggestion'
          messages?: any[]
          created_at?: string
        }
      }
      slack_notifications: {
        Row: {
          id: string
          user_id: string
          channel_id: string | null
          daily_reminder_time: string
          morning_briefing_time: string
          is_daily_reminder_enabled: boolean
          is_morning_briefing_enabled: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          channel_id?: string | null
          daily_reminder_time?: string
          morning_briefing_time?: string
          is_daily_reminder_enabled?: boolean
          is_morning_briefing_enabled?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          channel_id?: string | null
          daily_reminder_time?: string
          morning_briefing_time?: string
          is_daily_reminder_enabled?: boolean
          is_morning_briefing_enabled?: boolean
          created_at?: string
          updated_at?: string
        }
      }
    }
  }
}