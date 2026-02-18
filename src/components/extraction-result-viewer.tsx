'use client'

import { useMemo, useState } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { 
  Table2, 
  Code, 
  GitBranch, 
  AlertTriangle, 
  Download, 
  FileSpreadsheet,
  Layers,
  Database,
  ArrowRight,
  Loader2
} from 'lucide-react'
import { DataTableViewer } from './data-table-viewer'
import { JsonViewer } from './json-viewer'

interface ExtractionResultViewerProps {
  result: any
  onExport?: (format: 'json') => void
}

export function ExtractionResultViewer({ result, onExport }: ExtractionResultViewerProps) {
  const [activeSheet, setActiveSheet] = useState<string>('all')
  const [selectedSheets, setSelectedSheets] = useState<Set<string>>(new Set())
  const [isExporting, setIsExporting] = useState(false)

  const sheets = useMemo(() => {
    return Object.keys(result.sheets || {})
  }, [result.sheets])

  // Initialize selected sheets when sheets change
  useMemo(() => {
    if (sheets.length > 0 && selectedSheets.size === 0) {
      setSelectedSheets(new Set(sheets))
    }
  }, [sheets, selectedSheets.size])

  const currentSheetData = useMemo(() => {
    if (activeSheet === 'all') {
      return result.records || []
    }
    return (result.records || []).filter((r: any) => r._source_sheet === activeSheet)
  }, [result.records, activeSheet])

  const currentHeaders = useMemo(() => {
    if (activeSheet === 'all') {
      // Get all unique headers from all sheets
      const allHeaders = new Set<string>()
      Object.values(result.sheets || {}).forEach((sheet: any) => {
        (sheet.headers || []).forEach((h: string) => allHeaders.add(h))
      })
      return ['_source_sheet', ...Array.from(allHeaders)]
    }
    return result.sheets?.[activeSheet]?.headers || []
  }, [result.sheets, activeSheet])

  const toggleSheet = (sheetName: string) => {
    setSelectedSheets(prev => {
      const next = new Set(prev)
      if (next.has(sheetName)) {
        next.delete(sheetName)
      } else {
        next.add(sheetName)
      }
      return next
    })
  }

  const toggleAllSheets = () => {
    if (selectedSheets.size === sheets.length) {
      setSelectedSheets(new Set())
    } else {
      setSelectedSheets(new Set(sheets))
    }
  }

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `extraction_${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
    onExport?.('json')
  }

  const handleExportExcel = async () => {
    if (selectedSheets.size === 0) {
      alert('Please select at least one sheet to export')
      return
    }

    setIsExporting(true)
    try {
      const response = await fetch('/api/export', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          data: result,
          sheets: Array.from(selectedSheets),
          filename: `export_${Date.now()}.xlsx`,
        }),
      })

      if (!response.ok) {
        throw new Error('Export failed')
      }

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `export_${Date.now()}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Export error:', error)
      alert('Failed to export Excel file')
    } finally {
      setIsExporting(false)
    }
  }

  const metadata = result.metadata || {}
  const schema = result.schema || {}
  const warnings = result.warnings || []

  const selectedRecordsCount = useMemo(() => {
    return (result.records || []).filter((r: any) => selectedSheets.has(r._source_sheet)).length
  }, [result.records, selectedSheets])

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900 border-green-200 dark:border-green-800">
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-green-600" />
              <span className="text-sm text-green-700 dark:text-green-400">Sheets</span>
            </div>
            <p className="text-2xl font-bold text-green-700 dark:text-green-300 mt-1">
              {metadata.total_sheets || 0}
            </p>
          </CardContent>
        </Card>
        
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950 dark:to-blue-900 border-blue-200 dark:border-blue-800">
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-blue-600" />
              <span className="text-sm text-blue-700 dark:text-blue-400">Records</span>
            </div>
            <p className="text-2xl font-bold text-blue-700 dark:text-blue-300 mt-1">
              {metadata.total_records?.toLocaleString() || 0}
            </p>
          </CardContent>
        </Card>
        
        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900 border-purple-200 dark:border-purple-800">
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-purple-600" />
              <span className="text-sm text-purple-700 dark:text-purple-400">Relationships</span>
            </div>
            <p className="text-2xl font-bold text-purple-700 dark:text-purple-300 mt-1">
              {(schema.formula_relationships?.length || 0) + (schema.foreign_keys?.length || 0)}
            </p>
          </CardContent>
        </Card>
        
        <Card className="bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-950 dark:to-amber-900 border-amber-200 dark:border-amber-800">
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <span className="text-sm text-amber-700 dark:text-amber-400">Warnings</span>
            </div>
            <p className="text-2xl font-bold text-amber-700 dark:text-amber-300 mt-1">
              {warnings.length}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Export Section */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Download className="h-4 w-4" />
            Export Options
          </CardTitle>
          <CardDescription>
            Select sheets to export and choose your preferred format
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* Sheet Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Select Sheets</span>
                <Button variant="ghost" size="sm" onClick={toggleAllSheets} className="h-7 text-xs">
                  {selectedSheets.size === sheets.length ? 'Deselect All' : 'Select All'}
                </Button>
              </div>
              <div className="flex flex-wrap gap-3">
                {sheets.map(sheet => (
                  <div key={sheet} className="flex items-center space-x-2">
                    <Checkbox
                      id={`sheet-${sheet}`}
                      checked={selectedSheets.has(sheet)}
                      onCheckedChange={() => toggleSheet(sheet)}
                    />
                    <Label htmlFor={`sheet-${sheet}`} className="text-sm cursor-pointer">
                      {sheet}
                      <span className="text-xs text-muted-foreground ml-1">
                        ({result.sheets[sheet]?.record_count || 0})
                      </span>
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            {/* Export Buttons */}
            <div className="flex items-center gap-3 pt-2">
              <Button 
                onClick={handleExportExcel} 
                disabled={isExporting || selectedSheets.size === 0}
                className="gap-2"
              >
                {isExporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4" />
                )}
                Export as Excel
              </Button>
              <Button variant="outline" onClick={handleExportJson} className="gap-2">
                <Code className="h-4 w-4" />
                Export as JSON
              </Button>
            </div>

            {selectedSheets.size > 0 && (
              <p className="text-sm text-muted-foreground">
                {selectedSheets.size} sheet{selectedSheets.size !== 1 ? 's' : ''} selected • {selectedRecordsCount.toLocaleString()} records
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Main Content Tabs */}
      <Tabs defaultValue="data" className="w-full">
        <TabsList>
          <TabsTrigger value="data" className="gap-2">
            <Table2 className="h-4 w-4" />
            Data
          </TabsTrigger>
          <TabsTrigger value="json" className="gap-2">
            <Code className="h-4 w-4" />
            JSON
          </TabsTrigger>
          <TabsTrigger value="schema" className="gap-2">
            <GitBranch className="h-4 w-4" />
            Schema
          </TabsTrigger>
          {warnings.length > 0 && (
            <TabsTrigger value="warnings" className="gap-2">
              <AlertTriangle className="h-4 w-4" />
              Warnings
              <Badge variant="secondary" className="ml-1 h-5 px-1.5">
                {warnings.length}
              </Badge>
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="data" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                  <CardTitle className="text-lg">Extracted Data</CardTitle>
                  <CardDescription>
                    {currentSheetData.length} records {activeSheet !== 'all' ? `from "${activeSheet}"` : 'across all sheets'}
                  </CardDescription>
                </div>
                
                {/* Sheet Tabs */}
                <div className="flex items-center gap-1 flex-wrap">
                  <Button
                    variant={activeSheet === 'all' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setActiveSheet('all')}
                    className="h-7"
                  >
                    All Sheets
                  </Button>
                  {sheets.map(sheet => (
                    <Button
                      key={sheet}
                      variant={activeSheet === sheet ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setActiveSheet(sheet)}
                      className="h-7"
                    >
                      <FileSpreadsheet className="h-3 w-3 mr-1" />
                      {sheet}
                    </Button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <DataTableViewer 
                data={currentSheetData} 
                headers={currentHeaders}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="json" className="mt-4">
          <JsonViewer data={result} maxHeight="600px" />
        </TabsContent>

        <TabsContent value="schema" className="mt-4">
          <div className="grid gap-4 md:grid-cols-2">
            {/* Primary Keys */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Database className="h-4 w-4" />
                  Primary Keys
                </CardTitle>
                <CardDescription>Detected unique identifiers per sheet</CardDescription>
              </CardHeader>
              <CardContent>
                {Object.keys(schema.primary_keys || {}).length > 0 ? (
                  <div className="space-y-2">
                    {Object.entries(schema.primary_keys || {}).map(([sheet, keys]: [string, any]) => (
                      <div key={sheet} className="flex items-center gap-2 p-2 bg-muted rounded-md">
                        <Badge variant="outline">{sheet}</Badge>
                        <ArrowRight className="h-3 w-3 text-muted-foreground" />
                        <div className="flex gap-1">
                          {keys.map((key: string) => (
                            <Badge key={key} variant="secondary">{key}</Badge>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No primary keys detected</p>
                )}
              </CardContent>
            </Card>

            {/* Foreign Keys */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <GitBranch className="h-4 w-4" />
                  Foreign Key Relationships
                </CardTitle>
                <CardDescription>Detected relationships between sheets</CardDescription>
              </CardHeader>
              <CardContent>
                {(schema.foreign_keys || []).length > 0 ? (
                  <div className="space-y-2">
                    {schema.foreign_keys.map((fk: any, idx: number) => (
                      <div key={idx} className="flex items-center gap-2 p-2 bg-muted rounded-md text-sm">
                        <Badge variant="outline">{fk.from_sheet}</Badge>
                        <Badge variant="secondary">{fk.from_column}</Badge>
                        <ArrowRight className="h-3 w-3 text-muted-foreground" />
                        <Badge variant="outline">{fk.to_sheet}</Badge>
                        <Badge variant="secondary">{fk.to_column}</Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No foreign key relationships detected</p>
                )}
              </CardContent>
            </Card>

            {/* Formula Relationships */}
            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Code className="h-4 w-4" />
                  Cross-Sheet Formula References
                </CardTitle>
                <CardDescription>Detected formula-based relationships between sheets</CardDescription>
              </CardHeader>
              <CardContent>
                {(schema.formula_relationships || []).length > 0 ? (
                  <ScrollArea className="h-48">
                    <div className="space-y-2">
                      {schema.formula_relationships.map((rel: any, idx: number) => (
                        <div key={idx} className="flex items-center gap-2 p-2 bg-muted rounded-md text-sm">
                          <Badge variant="outline">{rel.from_sheet}</Badge>
                          <Badge variant="secondary">{rel.from_cell}</Badge>
                          <ArrowRight className="h-3 w-3 text-muted-foreground" />
                          <Badge variant="default">{rel.formula_type}</Badge>
                          <div className="flex gap-1">
                            {rel.references.map((ref: any, refIdx: number) => (
                              <Badge key={refIdx} variant="outline">{ref.sheet}</Badge>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                ) : (
                  <p className="text-sm text-muted-foreground">No cross-sheet formula references detected</p>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {warnings.length > 0 && (
          <TabsContent value="warnings" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  Extraction Warnings
                </CardTitle>
                <CardDescription>Issues encountered during extraction</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {warnings.map((warning: string, idx: number) => (
                    <div key={idx} className="p-3 bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 rounded-md">
                      <p className="text-sm text-amber-800 dark:text-amber-200">{warning}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}
