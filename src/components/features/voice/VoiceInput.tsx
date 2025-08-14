'use client'

import { useState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Mic, MicOff, Volume2, VolumeX, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface VoiceInputProps {
  onTranscript: (transcript: string) => void
  autoSend?: boolean
  language?: string
  disabled?: boolean
  className?: string
}

// Extend Window interface for webkitSpeechRecognition
declare global {
  interface Window {
    webkitSpeechRecognition: any
    SpeechRecognition: any
  }
}

export function VoiceInput({
  onTranscript,
  autoSend = false,
  language = 'ja-JP',
  disabled = false,
  className
}: VoiceInputProps) {
  const [isListening, setIsListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [finalTranscript, setFinalTranscript] = useState('')
  const [isSupported, setIsSupported] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [permissionDenied, setPermissionDenied] = useState(false)
  
  const recognitionRef = useRef<any>(null)
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)

  useEffect(() => {
    // Check if speech recognition is supported
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    setIsSupported(!!SpeechRecognition)

    if (SpeechRecognition) {
      const recognition = new SpeechRecognition()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = language
      recognition.maxAlternatives = 1

      recognition.onstart = () => {
        setIsListening(true)
        setError(null)
        setPermissionDenied(false)
        console.log('Speech recognition started')
      }

      recognition.onresult = (event: any) => {
        let interimTranscript = ''
        let finalText = ''

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          if (result.isFinal) {
            finalText += result[0].transcript
          } else {
            interimTranscript += result[0].transcript
          }
        }

        setTranscript(interimTranscript)
        
        if (finalText) {
          setFinalTranscript(prev => prev + finalText)
          
          if (autoSend) {
            onTranscript(finalText.trim())
          }
          
          // Reset auto-stop timer
          if (timeoutRef.current) {
            clearTimeout(timeoutRef.current)
          }
          
          // Auto-stop after 3 seconds of silence
          timeoutRef.current = setTimeout(() => {
            if (isListening) {
              stopListening()
            }
          }, 3000)
        }
      }

      recognition.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error)
        
        switch (event.error) {
          case 'no-speech':
            setError('音声が検出されませんでした。もう一度お試しください。')
            break
          case 'audio-capture':
            setError('マイクにアクセスできません。設定を確認してください。')
            break
          case 'not-allowed':
            setError('マイクの使用が許可されていません。')
            setPermissionDenied(true)
            break
          case 'network':
            setError('ネットワークエラーが発生しました。')
            break
          default:
            setError('音声認識エラーが発生しました。')
        }
        
        setIsListening(false)
      }

      recognition.onend = () => {
        setIsListening(false)
        console.log('Speech recognition ended')
        
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current)
        }
      }

      recognitionRef.current = recognition
    }

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
    }
  }, [language, autoSend, onTranscript, isListening])

  const startListening = async () => {
    if (!recognitionRef.current || disabled) return

    try {
      // Request microphone permission
      await navigator.mediaDevices.getUserMedia({ audio: true })
      
      setTranscript('')
      setFinalTranscript('')
      setError(null)
      
      recognitionRef.current.start()
    } catch (err) {
      console.error('Microphone permission error:', err)
      setError('マイクの使用許可が必要です。')
      setPermissionDenied(true)
    }
  }

  const stopListening = () => {
    if (recognitionRef.current && isListening) {
      recognitionRef.current.stop()
      
      // Send final transcript if not auto-send
      if (!autoSend && finalTranscript.trim()) {
        onTranscript(finalTranscript.trim())
      }
    }
  }

  const toggleListening = () => {
    if (isListening) {
      stopListening()
    } else {
      startListening()
    }
  }

  const clearTranscript = () => {
    setTranscript('')
    setFinalTranscript('')
  }

  if (!isSupported) {
    return (
      <Card className={cn('border-gray-200', className)}>
        <CardContent className="flex items-center justify-center p-6">
          <div className="text-center text-gray-500">
            <VolumeX className="h-8 w-8 mx-auto mb-2" />
            <p className="text-sm">音声認識はこのブラウザでサポートされていません</p>
            <p className="text-xs mt-1">Chrome、Edge、Safariをお試しください</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className={cn('border-gray-200', className)}>
      <CardContent className="p-4">
        <div className="space-y-4">
          {/* Control buttons */}
          <div className="flex items-center justify-center gap-3">
            <Button
              onClick={toggleListening}
              disabled={disabled || permissionDenied}
              variant={isListening ? "destructive" : "default"}
              size="lg"
              className={cn(
                "h-12 w-12 rounded-full",
                isListening && "animate-pulse"
              )}
            >
              {isListening ? (
                <MicOff className="h-5 w-5" />
              ) : (
                <Mic className="h-5 w-5" />
              )}
            </Button>
            
            {(finalTranscript || transcript) && (
              <Button
                onClick={clearTranscript}
                variant="outline"
                size="sm"
              >
                クリア
              </Button>
            )}
          </div>

          {/* Status indicator */}
          <div className="text-center">
            {isListening ? (
              <div className="flex items-center justify-center gap-2 text-green-600">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm">音声を認識中...</span>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 text-gray-500">
                <Volume2 className="h-4 w-4" />
                <span className="text-sm">マイクボタンを押して話してください</span>
              </div>
            )}
          </div>

          {/* Error message */}
          {error && (
            <div className="text-center text-red-600 text-sm bg-red-50 rounded-lg p-3">
              {error}
              {permissionDenied && (
                <div className="mt-2 text-xs">
                  ブラウザの設定でマイクの使用を許可してください
                </div>
              )}
            </div>
          )}

          {/* Transcript display */}
          {(finalTranscript || transcript) && (
            <div className="space-y-2">
              <div className="text-xs text-gray-600 font-medium">認識結果:</div>
              <div className="bg-gray-50 rounded-lg p-3 min-h-[60px]">
                <span className="text-gray-900">{finalTranscript}</span>
                <span className="text-gray-400 italic">{transcript}</span>
              </div>
              
              {!autoSend && finalTranscript && !isListening && (
                <Button
                  onClick={() => onTranscript(finalTranscript.trim())}
                  className="w-full"
                  size="sm"
                >
                  この内容を送信
                </Button>
              )}
            </div>
          )}

          {/* Tips */}
          <div className="text-xs text-gray-500 text-center space-y-1">
            <div>💡 ヒント: はっきりと話すとより正確に認識されます</div>
            <div>🔇 3秒間無音が続くと自動で停止します</div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}