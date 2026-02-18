'use client'

import { useState, useCallback } from 'react'
import { FileDropZone } from '@/components/file-drop-zone'
import { ExtractionResultViewer } from '@/components/extraction-result-viewer'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { 
  FileSpreadsheet, 
  History, 
  Loader2, 
  AlertCircle, 
  CheckCircle2,
  RefreshCw,
  Download
} from 'lucide-react'
import { toast } from 'sonner'

interface ExtractionResult {
  success: boolean
  metadata: {
    source_file: string
    source_sheets: string[]
    extraction_timestamp: string
    total_sheets: number
    total_records: number
  }
  sheets: Record<string, any>
  records: any[]
  schema: {
    primary_keys: Record<string, string[]>
    foreign_keys: any[]
    formula_relationships: any[]
  }
  warnings: string[]
}

interface Extraction {
  id: string
  filename: string
  fileSize: number
  status: string
  sheetCount: number
  recordCount: number
  createdAt: string
  result?: ExtractionResult
}

export default function Home() {
  const [isProcessing, setIsProcessing] = useState(false)
  const [result, setResult] = useState<ExtractionResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<Extraction[]>([])
  const [showHistory, setShowHistory] = useState(false)

  const handleFileSelect = useCallback(async (file: File) => {
    setIsProcessing(true)
    setError(null)
    setResult(null)

    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await fetch('/api/extract', {
        method: 'POST',
        body: formData,
      })

      // Check if response is JSON
      const contentType = response.headers.get('content-type')
      if (!contentType || !contentType.includes('application/json')) {
        const text = await response.text()
        console.error('Non-JSON response:', text.substring(0, 500))
        throw new Error('Server returned an invalid response. Please try again.')
      }

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to extract data from Excel file')
      }

      console.log('Extraction result:', {
        totalRecords: data.metadata?.total_records,
        recordsArrayLength: data.records?.length,
        sheetsCount: Object.keys(data.sheets || {}).length
      })

      setResult(data)
      toast.success(`Extracted ${data.metadata?.total_records || 0} records from ${data.metadata?.total_sheets || 0} sheets`)
      
      // Refresh history
      fetchHistory()
    } catch (err: any) {
      console.error('Extraction error:', err)
      setError(err.message || 'An unexpected error occurred')
      toast.error('Extraction failed')
    } finally {
      setIsProcessing(false)
    }
  }, [])

  const fetchHistory = useCallback(async () => {
    try {
      const response = await fetch('/api/extract')
      const data = await response.json()
      setHistory(data.extractions || [])
    } catch (err) {
      console.error('Failed to fetch history:', err)
    }
  }, [])

  const loadFromHistory = useCallback(async (id: string) => {
    setIsProcessing(true)
    setError(null)
    
    try {
      const response = await fetch(`/api/extract?id=${id}`)
      const data = await response.json()
      
      if (data.result) {
        setResult(data.result)
        toast.success('Loaded from history')
      }
    } catch (err: any) {
      setError('Failed to load from history')
      toast.error('Failed to load from history')
    } finally {
      setIsProcessing(false)
    }
  }, [])

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString()
  }

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-gradient-to-br from-green-500 to-emerald-600 p-2">
                <FileSpreadsheet className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold">Excel Data Extractor</h1>
                <p className="text-sm text-muted-foreground">Multi-sheet extraction with relationship detection</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setShowHistory(!showHistory)
                if (!showHistory) fetchHistory()
              }}
              className="gap-2"
            >
              <History className="h-4 w-4" />
              History
              {history.length > 0 && (
                <Badge variant="secondary" className="ml-1">{history.length}</Badge>
              )}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 container mx-auto px-4 py-6">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Upload Section */}
          {!result && (
            <Card className="border-0 shadow-lg">
              <CardHeader className="text-center pb-2">
                <CardTitle className="text-2xl">Upload Excel File</CardTitle>
                <CardDescription>
                  Upload an Excel workbook to extract data from all sheets with automatic relationship detection
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6">
                <FileDropZone onFileSelect={handleFileSelect} isProcessing={isProcessing} />
                
                {isProcessing && (
                  <div className="flex items-center justify-center gap-3 mt-6">
                    <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    <span className="text-muted-foreground">Processing your Excel file...</span>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Error Display */}
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Extraction Failed</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* Results Display */}
          {result && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-green-500" />
                  <span className="font-medium">Extraction Complete</span>
                  <Badge variant="secondary">{result.metadata.source_file}</Badge>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setResult(null)
                    setError(null)
                  }}
                  className="gap-2"
                >
                  <RefreshCw className="h-4 w-4" />
                  Extract Another File
                </Button>
              </div>
              <ExtractionResultViewer result={result} />
            </div>
          )}

          {/* History Panel */}
          {showHistory && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <History className="h-4 w-4" />
                  Extraction History
                </CardTitle>
                <CardDescription>
                  Previously extracted files
                </CardDescription>
              </CardHeader>
              <CardContent>
                {history.length > 0 ? (
                  <div className="space-y-2">
                    {history.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 transition-colors cursor-pointer"
                        onClick={() => loadFromHistory(item.id)}
                      >
                        <div className="flex items-center gap-3">
                          <FileSpreadsheet className="h-5 w-5 text-green-600" />
                          <div>
                            <p className="font-medium">{item.filename}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatFileSize(item.fileSize)} • {formatDate(item.createdAt)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <p className="text-sm font-medium">{item.recordCount} records</p>
                            <p className="text-xs text-muted-foreground">{item.sheetCount} sheets</p>
                          </div>
                          <Badge
                            variant={item.status === 'completed' ? 'default' : item.status === 'failed' ? 'destructive' : 'secondary'}
                          >
                            {item.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    No extraction history yet
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Features Section */}
          {!result && !isProcessing && (
            <div className="grid gap-4 md:grid-cols-3 mt-8">
              <Card className="border-0 shadow">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <FileSpreadsheet className="h-4 w-4 text-green-500" />
                    Multi-Sheet Analysis
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    Automatically extracts data from all sheets in your workbook, not just the active one.
                  </p>
                </CardContent>
              </Card>

              <Card className="border-0 shadow">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <svg className="h-4 w-4 text-purple-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 2L2 7l10 5 10-5-10-5z" />
                      <path d="M2 17l10 5 10-5" />
                      <path d="M2 12l10 5 10-5" />
                    </svg>
                    Cross-Sheet References
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    Detects and resolves VLOOKUP, XLOOKUP, INDEX-MATCH, and INDIRECT formulas across sheets.
                  </p>
                </CardContent>
              </Card>

              <Card className="border-0 shadow">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Download className="h-4 w-4 text-blue-500" />
                    Export to Excel
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    Select specific sheets and export them as a new clean Excel file with proper formatting.
                  </p>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t bg-white/50 dark:bg-slate-900/50">
        <div className="container mx-auto px-4 py-4">
          <p className="text-sm text-center text-muted-foreground">
            Excel Data Extraction Engine • Supports .xlsx and .xls files • Extract & Export with ease
          </p>
        </div>
      </footer>
    </div>
  )
}

