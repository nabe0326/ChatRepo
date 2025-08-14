'use client'

import React from 'react'
import { Check } from 'lucide-react'

interface CheckboxProps {
  checked?: boolean
  onChange?: (checked: boolean) => void
  disabled?: boolean
  className?: string
  id?: string
  children?: React.ReactNode
}

export function Checkbox({
  checked = false,
  onChange,
  disabled = false,
  className = '',
  id,
  children
}: CheckboxProps) {
  const handleChange = () => {
    if (!disabled && onChange) {
      onChange(!checked)
    }
  }

  const baseClasses = `
    inline-flex items-center justify-center w-4 h-4 border-2 rounded
    cursor-pointer transition-colors duration-200
    ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
    ${checked 
      ? 'bg-blue-600 border-blue-600 text-white' 
      : 'border-gray-300 hover:border-gray-400'
    }
  `.trim().replace(/\s+/g, ' ')

  if (children) {
    return (
      <label className={`flex items-center gap-2 cursor-pointer ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}>
        <div
          className={baseClasses}
          onClick={handleChange}
        >
          {checked && <Check className="w-3 h-3" />}
        </div>
        <span className="text-sm">{children}</span>
        <input
          type="checkbox"
          checked={checked}
          onChange={() => {}} // Handled by div click
          disabled={disabled}
          className="sr-only"
          id={id}
        />
      </label>
    )
  }

  return (
    <div
      className={`${baseClasses} ${className}`}
      onClick={handleChange}
      role="checkbox"
      aria-checked={checked}
      tabIndex={disabled ? -1 : 0}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault()
          handleChange()
        }
      }}
    >
      {checked && <Check className="w-3 h-3" />}
      <input
        type="checkbox"
        checked={checked}
        onChange={() => {}} // Handled by div click
        disabled={disabled}
        className="sr-only"
        id={id}
      />
    </div>
  )
}