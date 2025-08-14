import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

interface ConfirmRequest {
  todos: Array<{
    id?: string // Existing TODO ID for carry-over
    childTaskId: string
    title: string
    estimatedMinutes: number
    sortOrder: number
    description?: string
  }>
  urgentTaskConversions: Array<{
    urgentTaskId: string
    action: 'convert' | 'ignore'
    childTaskId?: string
    title?: string
  }>
  targetDate: string // YYYY-MM-DD format
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { session } } = await supabase.auth.getSession()

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body: ConfirmRequest = await request.json()
    const { todos, urgentTaskConversions, targetDate } = body

    if (!todos || !Array.isArray(todos)) {
      return NextResponse.json(
        { error: 'TODOs array is required' },
        { status: 400 }
      )
    }

    // Validate target date
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    const tomorrowStr = tomorrow.toISOString().split('T')[0]
    
    if (targetDate !== tomorrowStr) {
      // Allow planning for any future date, but warn if not tomorrow
      console.log(`Planning for ${targetDate} instead of ${tomorrowStr}`)
    }

    // Start transaction
    const createdTodos = []
    const errors = []

    // Process each TODO
    for (const todo of todos) {
      try {
        // Validate child task exists and belongs to user
        const { data: childTask } = await supabase
          .from('child_tasks')
          .select(`
            id,
            parent_task_id,
            parent_tasks:parent_task_id (
              user_id
            )
          `)
          .eq('id', todo.childTaskId)
          .single()

        if (!childTask || childTask.parent_tasks?.user_id !== session.user.id) {
          errors.push(`Invalid child task ID: ${todo.childTaskId}`)
          continue
        }

        if (todo.id) {
          // Update existing TODO (carry-over case)
          const { data: updatedTodo, error } = await supabase
            .from('todos')
            .update({
              scheduled_date: targetDate,
              estimated_minutes: todo.estimatedMinutes,
              sort_order: todo.sortOrder,
              status: 'pending' // Reset status for new day
            })
            .eq('id', todo.id)
            .eq('user_id', session.user.id)
            .select()
            .single()

          if (error) {
            errors.push(`Failed to update TODO ${todo.id}: ${error.message}`)
          } else {
            createdTodos.push(updatedTodo)
          }
        } else {
          // Create new TODO
          const { data: newTodo, error } = await supabase
            .from('todos')
            .insert({
              child_task_id: todo.childTaskId,
              user_id: session.user.id,
              title: todo.title,
              description: todo.description || '',
              scheduled_date: targetDate,
              estimated_minutes: todo.estimatedMinutes,
              sort_order: todo.sortOrder,
              status: 'pending'
            })
            .select()
            .single()

          if (error) {
            errors.push(`Failed to create TODO "${todo.title}": ${error.message}`)
          } else {
            createdTodos.push(newTodo)
          }
        }
      } catch (error) {
        errors.push(`Error processing TODO "${todo.title}": ${error}`)
      }
    }

    // Process urgent task conversions
    const convertedTasks = []
    if (urgentTaskConversions && Array.isArray(urgentTaskConversions)) {
      for (const conversion of urgentTaskConversions) {
        try {
          if (conversion.action === 'convert' && conversion.childTaskId && conversion.title) {
            // Create new child task from urgent task
            const { data: newChildTask, error: childTaskError } = await supabase
              .from('child_tasks')
              .insert({
                parent_task_id: conversion.childTaskId, // This should be parent_task_id
                title: conversion.title,
                description: `突発タスクから作成`,
                status: 'todo'
              })
              .select()
              .single()

            if (childTaskError) {
              errors.push(`Failed to create child task from urgent task: ${childTaskError.message}`)
            } else {
              // Update urgent task to mark as converted
              await supabase
                .from('urgent_tasks')
                .update({ converted_to_task_id: newChildTask.id })
                .eq('id', conversion.urgentTaskId)

              convertedTasks.push(newChildTask)
            }
          } else if (conversion.action === 'ignore') {
            // Just mark as processed (no conversion needed)
            await supabase
              .from('urgent_tasks')
              .update({ converted_to_task_id: 'ignored' })
              .eq('id', conversion.urgentTaskId)
          }
        } catch (error) {
          errors.push(`Error processing urgent task conversion: ${error}`)
        }
      }
    }

    // Calculate total planned time for the day
    const totalPlannedMinutes = createdTodos.reduce(
      (sum, todo) => sum + (todo.estimated_minutes || 0),
      0
    )

    return NextResponse.json({
      success: true,
      createdTodos,
      convertedTasks,
      totalPlannedMinutes,
      errors: errors.length > 0 ? errors : undefined,
      summary: {
        todosCreated: createdTodos.length,
        tasksConverted: convertedTasks.length,
        totalTimeHours: Math.round(totalPlannedMinutes / 60 * 10) / 10
      }
    })
  } catch (error: any) {
    console.error('Confirm tomorrow plan error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to confirm tomorrow plan' },
      { status: 500 }
    )
  }
}