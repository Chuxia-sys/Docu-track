'use client'

import { useMemo } from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

interface DataTableViewerProps {
  data: Record<string, any>[]
  headers: string[]
}

export function DataTableViewer({ data, headers }: DataTableViewerProps) {
  console.log('DataTableViewer rendering:', {
    dataLength: data.length,
    headersLength: headers.length,
    firstFewRecords: data.slice(0, 3),
    lastFewRecords: data.slice(-3)
  })

  const formatValue = (value: any): { display: string; type: string } => {
    if (value === null || value === undefined) {
      return { display: '—', type: 'null' }
    }
    if (typeof value === 'boolean') {
      return { display: value ? 'true' : 'false', type: 'boolean' }
    }
    if (typeof value === 'number') {
      if (value >= 0 && value <= 1 && value !== 0) {
        return { display: `${(value * 100).toFixed(2)}%`, type: 'percentage' }
      }
      return { display: value.toLocaleString(), type: 'number' }
    }
    if (value instanceof Date || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value))) {
      return { display: String(value).split('T')[0], type: 'date' }
    }
    const strValue = String(value)
    if (strValue.length > 80) {
      return { display: strValue.substring(0, 80) + '...', type: 'text-long' }
    }
    return { display: strValue, type: 'text' }
  }

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'number':
        return 'text-blue-600 dark:text-blue-400'
      case 'percentage':
        return 'text-green-600 dark:text-green-400'
      case 'date':
        return 'text-purple-600 dark:text-purple-400'
      case 'boolean':
        return 'text-orange-600 dark:text-orange-400'
      case 'null':
        return 'text-muted-foreground italic'
      default:
        return ''
    }
  }

  if (!data.length) {
    return (
      <div className="flex items-center justify-center h-48 text-muted-foreground">
        No data available
      </div>
    )
  }

  return (
    <TooltipProvider>
      <div className="space-y-3">
        {/* Record Count Info */}
        <p className="text-sm text-muted-foreground">
          Total: {data.length.toLocaleString()} records
        </p>

        {/* Scrollable Table Container */}
        <div className="rounded-md border">
          <ScrollArea className="h-[600px] w-full">
            <div className="min-w-max p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="w-14 font-semibold sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
                      #
                    </TableHead>
                    {headers.map((header, idx) => (
                      <TableHead 
                        key={idx} 
                        className="font-semibold whitespace-nowrap min-w-[100px] sticky top-0 bg-muted/80 backdrop-blur-sm z-10"
                      >
                        {header}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map((row, rowIdx) => (
                    <TableRow
                      key={rowIdx}
                      className={cn(
                        'hover:bg-muted/30 transition-colors',
                        rowIdx % 2 === 0 ? 'bg-transparent' : 'bg-muted/5'
                      )}
                    >
                      <TableCell className="text-muted-foreground text-xs font-mono bg-muted/30 sticky left-0">
                        {rowIdx + 1}
                      </TableCell>
                      {headers.map((header, colIdx) => {
                        const value = row[header]
                        const { display, type } = formatValue(value)

                        return (
                          <TableCell
                            key={colIdx}
                            className={cn(
                              getTypeColor(type),
                              type === 'null' && 'opacity-60'
                            )}
                          >
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="cursor-default block truncate max-w-[300px]">
                                  {display}
                                </span>
                              </TooltipTrigger>
                              {type === 'text-long' && (
                                <TooltipContent side="top" className="max-w-md z-50">
                                  <p className="text-xs break-all">{String(value)}</p>
                                </TooltipContent>
                              )}
                            </Tooltip>
                          </TableCell>
                        )
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </ScrollArea>
        </div>
      </div>
    </TooltipProvider>
  )
}
