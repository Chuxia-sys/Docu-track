import { NextRequest, NextResponse } from 'next/server';

const EXTRACTOR_PORT = 3002;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { data, sheets, filename } = body;

    if (!data) {
      return NextResponse.json({ error: 'No data provided' }, { status: 400 });
    }

    // Forward to Python export service
    const response = await fetch(
      `http://localhost:${EXTRACTOR_PORT}/export?XTransformPort=${EXTRACTOR_PORT}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          data,
          sheets: sheets || [],
          filename: filename || 'export.xlsx',
        }),
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Export failed' }));
      return NextResponse.json(
        { error: errorData.error || 'Export failed' },
        { status: response.status }
      );
    }

    // Get the Excel file as array buffer
    const arrayBuffer = await response.arrayBuffer();

    // Return the Excel file
    return new NextResponse(arrayBuffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename || 'export.xlsx'}"`,
      },
    });
  } catch (error: any) {
    console.error('Export API error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to export to Excel' },
      { status: 500 }
    );
  }
}
