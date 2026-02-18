import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

const EXTRACTOR_PORT = 3002;

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    
    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // Check file size (limit to 50MB)
    if (file.size > 50 * 1024 * 1024) {
      return NextResponse.json({ 
        error: 'File too large. Maximum size is 50MB.' 
      }, { status: 400 });
    }

    // Create extraction record
    const extraction = await db.extraction.create({
      data: {
        filename: file.name,
        fileSize: file.size,
        status: 'processing',
      },
    });

    try {
      // Forward to Python extraction service
      const extractFormData = new FormData();
      extractFormData.append('file', file);

      const response = await fetch(
        `http://localhost:${EXTRACTOR_PORT}/extract?XTransformPort=${EXTRACTOR_PORT}`,
        {
          method: 'POST',
          body: extractFormData,
        }
      );

      // Check content type
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        const text = await response.text();
        console.error('Non-JSON response from extraction service:', text.substring(0, 500));
        throw new Error('Extraction service returned an invalid response');
      }

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Extraction failed');
      }

      // Update extraction record
      await db.extraction.update({
        where: { id: extraction.id },
        data: {
          status: 'completed',
          sheetCount: result.metadata?.total_sheets || 0,
          recordCount: result.metadata?.total_records || 0,
          result: JSON.stringify(result),
        },
      });

      return NextResponse.json({
        success: true,
        extractionId: extraction.id,
        ...result,
      });
    } catch (extractError: any) {
      // Update extraction record with error
      await db.extraction.update({
        where: { id: extraction.id },
        data: {
          status: 'failed',
          error: extractError.message,
        },
      });

      throw extractError;
    }
  } catch (error: any) {
    console.error('Extraction API error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to process Excel file' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (id) {
      const extraction = await db.extraction.findUnique({
        where: { id },
      });

      if (!extraction) {
        return NextResponse.json({ error: 'Extraction not found' }, { status: 404 });
      }

      return NextResponse.json({
        ...extraction,
        result: extraction.result ? JSON.parse(extraction.result) : null,
      });
    }

    // Get all extractions
    const extractions = await db.extraction.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return NextResponse.json({ extractions });
  } catch (error: any) {
    console.error('Get extraction error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to get extraction' },
      { status: 500 }
    );
  }
}
