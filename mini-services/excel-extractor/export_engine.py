#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Excel Export Engine

Exports selected sheets and data to a new Excel file.
"""

import openpyxl
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
import json
import sys
import os
from datetime import datetime
from typing import Any, Dict, List
import traceback
import io

# Set UTF-8 encoding for stdout to handle Unicode characters on Windows
if sys.platform == 'win32':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

def create_excel_from_data(data: Dict[str, Any], selected_sheets: List[str], output_path: str) -> str:
    """Create an Excel file from extracted data"""
    
    wb = Workbook()
    wb.remove(wb.active)  # Remove default sheet
    
    # Define styles
    header_font = Font(name='Arial', size=11, bold=True, color='FFFFFF')
    header_fill = PatternFill(start_color='1B3F66', end_color='1B3F66', fill_type='solid')
    header_alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
    
    data_font = Font(name='Arial', size=10)
    data_alignment = Alignment(horizontal='left', vertical='center')
    number_alignment = Alignment(horizontal='right', vertical='center')
    
    thin_border = Border(
        left=Side(style='thin', color='CCCCCC'),
        right=Side(style='thin', color='CCCCCC'),
        top=Side(style='thin', color='CCCCCC'),
        bottom=Side(style='thin', color='CCCCCC')
    )
    
    alt_fill = PatternFill(start_color='F5F5F5', end_color='F5F5F5', fill_type='solid')
    
    for sheet_name in selected_sheets:
        if sheet_name not in data.get('sheets', {}):
            continue
        
        sheet_info = data['sheets'][sheet_name]
        headers = sheet_info.get('headers', [])
        
        # Get records for this sheet
        records = [r for r in data.get('records', []) if r.get('_source_sheet') == sheet_name]
        
        # Create sheet
        ws = wb.create_sheet(title=sheet_name[:31])  # Excel sheet name limit
        
        # Write headers
        for col_idx, header in enumerate(headers, start=1):
            cell = ws.cell(row=1, column=col_idx, value=header)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = header_alignment
            cell.border = thin_border
        
        # Write data
        for row_idx, record in enumerate(records, start=2):
            for col_idx, header in enumerate(headers, start=1):
                value = record.get(header)
                
                # Format value
                if value is None:
                    value = ''
                elif isinstance(value, bool):
                    value = 'Yes' if value else 'No'
                elif isinstance(value, datetime):
                    value = value.strftime('%Y-%m-%d')
                
                cell = ws.cell(row=row_idx, column=col_idx, value=value)
                cell.font = data_font
                cell.border = thin_border
                
                # Apply number alignment for numeric values
                if isinstance(value, (int, float)) and not isinstance(value, bool):
                    cell.alignment = number_alignment
                else:
                    cell.alignment = data_alignment
                
                # Alternating row colors
                if row_idx % 2 == 0:
                    cell.fill = alt_fill
        
        # Auto-adjust column widths
        for col_idx, header in enumerate(headers, start=1):
            max_length = len(str(header))
            for row_idx in range(2, min(len(records) + 2, 100)):  # Sample first 100 rows
                cell_value = ws.cell(row=row_idx, column=col_idx).value
                if cell_value:
                    max_length = max(max_length, min(len(str(cell_value)), 50))
            
            ws.column_dimensions[get_column_letter(col_idx)].width = max_length + 2
        
        # Freeze header row
        ws.freeze_panes = 'A2'
    
    # If no sheets were created, add a summary sheet
    if len(wb.worksheets) == 0:
        ws = wb.create_sheet(title='Summary')
        ws['A1'] = 'No sheets were selected for export'
    
    wb.save(output_path)
    return output_path


def main():
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Usage: export_engine.py <json_data_file> <output_excel_file> [selected_sheets...]"}))
        sys.exit(1)
    
    json_file = sys.argv[1]
    output_file = sys.argv[2]
    selected_sheets = sys.argv[3:] if len(sys.argv) > 3 else []
    
    try:
        # Load JSON data
        with open(json_file, 'r', encoding='utf-8') as f:
            data = json.load(f)
        
        # If no sheets specified, export all
        if not selected_sheets:
            selected_sheets = list(data.get('sheets', {}).keys())
        
        # Create Excel file
        create_excel_from_data(data, selected_sheets, output_file)
        
        result = {
            "success": True,
            "output_file": output_file,
            "sheets_exported": selected_sheets,
            "total_records": sum(
                len([r for r in data.get('records', []) if r.get('_source_sheet') == s])
                for s in selected_sheets
            )
        }
        print(json.dumps(result))
        
    except Exception as e:
        error_result = {
            "error": str(e),
            "traceback": traceback.format_exc()
        }
        print(json.dumps(error_result))
        sys.exit(1)


if __name__ == "__main__":
    main()
