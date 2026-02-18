'use client'

import { useState, useMemo } from 'react'
import { Copy, Check, ChevronDown, ChevronRight, Braces } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'

interface JsonViewerProps {
  data: any
  maxHeight?: string
  collapsible?: boolean
}

export function JsonViewer({ data, maxHeight = '500px', collapsible = true }: JsonViewerProps) {
  const [copied, setCopied] = useState(false)
  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(new Set())

  const jsonString = useMemo(() => {
    return JSON.stringify(data, null, 2)
  }, [data])

  const copyToClipboard = async () => {
    await navigator.clipboard.writeText(jsonString)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const toggleCollapse = (path: string) => {
    setCollapsedPaths(prev => {
      const next = new Set(prev)
      if (next.has(path)) {
        next.delete(path)
      } else {
        next.add(path)
      }
      return next
    })
  }

  const renderValue = (value: any, path: string = 'root', depth: number = 0): React.ReactNode => {
    const indent = depth * 20
    const isCollapsed = collapsedPaths.has(path)

    if (value === null) {
      return <span className="text-orange-500">null</span>
    }

    if (typeof value === 'boolean') {
      return <span className="text-purple-500">{value.toString()}</span>
    }

    if (typeof value === 'number') {
      return <span className="text-blue-500">{value}</span>
    }

    if (typeof value === 'string') {
      // Check if it's a date
      if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2})?/.test(value)) {
        return <span className="text-green-500">"{value}"</span>
      }
      return <span className="text-green-500">"{value}"</span>
    }

    if (Array.isArray(value)) {
      if (value.length === 0) {
        return <span className="text-muted-foreground">[]</span>
      }

      const isExpandable = collapsible && value.length > 0

      return (
        <div className="inline">
          {isExpandable && (
            <button
              onClick={() => toggleCollapse(path)}
              className="inline-flex items-center hover:bg-muted rounded p-0.5 mr-1"
            >
              {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          )}
          <span className="text-muted-foreground">[</span>
          {!isCollapsed ? (
            <div className="ml-5 border-l-2 border-muted pl-2">
              {value.map((item, idx) => (
                <div key={idx} className="leading-relaxed">
                  <span className="text-muted-foreground text-xs mr-2">{idx}:</span>
                  {renderValue(item, `${path}[${idx}]`, depth + 1)}
                </div>
              ))}
            </div>
          ) : (
            <span className="text-muted-foreground text-xs mx-1">... {value.length} items</span>
          )}
          <span className="text-muted-foreground">]</span>
        </div>
      )
    }

    if (typeof value === 'object') {
      const keys = Object.keys(value)
      if (keys.length === 0) {
        return <span className="text-muted-foreground">{}</span>
      }

      const isExpandable = collapsible && keys.length > 0

      return (
        <div className="inline">
          {isExpandable && (
            <button
              onClick={() => toggleCollapse(path)}
              className="inline-flex items-center hover:bg-muted rounded p-0.5 mr-1"
            >
              {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          )}
          <span className="text-muted-foreground">{}</span>
          {!isCollapsed ? (
            <div className="ml-5 border-l-2 border-muted pl-2">
              {keys.map((key, idx) => (
                <div key={key} className="leading-relaxed">
                  <span className="text-amber-600 dark:text-amber-400">"{key}"</span>
                  <span className="text-muted-foreground">: </span>
                  {renderValue(value[key], `${path}.${key}`, depth + 1)}
                </div>
              ))}
            </div>
          ) : (
            <span className="text-muted-foreground text-xs mx-1">... {keys.length} keys</span>
          )}
          <span className="text-muted-foreground">{}</span>
        </div>
      )
    }

    return <span>{String(value)}</span>
  }

  return (
    <div className="relative rounded-md border bg-muted/30">
      <div className="flex items-center justify-between px-4 py-2 border-b bg-muted/50">
        <div className="flex items-center gap-2">
          <Braces className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">JSON Output</span>
        </div>
        <Button variant="ghost" size="sm" onClick={copyToClipboard} className="h-7 gap-1">
          {copied ? (
            <>
              <Check className="h-3 w-3 text-green-500" />
              <span className="text-xs">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span className="text-xs">Copy</span>
            </>
          )}
        </Button>
      </div>
      <ScrollArea style={{ height: maxHeight }}>
        <pre className="p-4 text-sm font-mono leading-relaxed">
          {renderValue(data)}
        </pre>
      </ScrollArea>
    </div>
  )
}
