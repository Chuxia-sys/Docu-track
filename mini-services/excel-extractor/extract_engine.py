#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Multi-Sheet Excel Data Extraction Engine - Optimized Version

This engine extracts structured data from Excel workbooks with support for:
- All sheets analysis
- Cross-sheet reference detection (VLOOKUP, XLOOKUP, INDEX-MATCH, INDIRECT)
- Formula resolution
- Data type preservation
- Relationship mapping
"""

import openpyxl
from openpyxl import load_workbook
import json
import sys
import re
import os
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
import traceback
import io

# Set UTF-8 encoding for stdout to handle Unicode characters on Windows
if sys.platform == 'win32':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

# Configuration - No limits, extract all data
MAX_FORMULA_SCAN = 1000  # Limit formula scanning for performance (formulas only)

class ExcelExtractionEngine:
    def __init__(self, file_path: str):
        self.file_path = file_path
        self.workbook = None
        self.workbook_data_only = None
        self.sheets_data = {}
        self.relationships = []
        self.warnings = []
        
    def load_workbook(self):
        """Load workbook with both formulas and values"""
        try:
            # Load with formulas
            self.workbook = load_workbook(self.file_path, data_only=False)
            # Load with computed values
            self.workbook_data_only = load_workbook(self.file_path, data_only=True)
            return True
        except Exception as e:
            self.warnings.append(f"Error loading workbook: {str(e)}")
            return False
    
    def detect_table_range(self, sheet) -> Tuple[Optional[int], Optional[int], Optional[int], Optional[int]]:
        """Detect the actual data table range"""
        min_row, max_row = None, None
        min_col, max_col = None, None
        
        for row in sheet.iter_rows():
            for cell in row:
                if cell.value is not None:
                    if min_row is None or cell.row < min_row:
                        min_row = cell.row
                    if max_row is None or cell.row > max_row:
                        max_row = cell.row
                    if min_col is None or cell.column < min_col:
                        min_col = cell.column
                    if max_col is None or cell.column > max_col:
                        max_col = cell.column
        
        return min_row, max_row, min_col, max_col
    
    def extract_headers(self, sheet, min_row: int, min_col: int, max_col: int) -> List[str]:
        """Extract headers from the first non-empty row"""
        headers = []
        # Reset to read headers
        for idx, row in enumerate(sheet.iter_rows(min_row=min_row, max_row=min_row, min_col=min_col, max_col=max_col)):
            for cell in row:
                if cell.value is not None:
                    headers.append(str(cell.value).strip())
                else:
                    headers.append(f"Column_{cell.column}")
            break
        return headers
    
    def parse_formula(self, formula: str) -> Dict[str, Any]:
        """Parse formula to detect cross-sheet references"""
        formula_info = {
            "type": None,
            "references": [],
            "cross_sheet": False
        }
        
        if not formula or not isinstance(formula, str) or not formula.startswith('='):
            return formula_info
        
        formula_str = formula[1:]  # Remove leading =
        
        # Detect cross-sheet references like Sheet2!A1
        sheet_ref_pattern = r"(['\w]+)!([A-Z]+\d+)"
        simple_refs = re.findall(sheet_ref_pattern, formula_str)
        
        if simple_refs:
            formula_info["cross_sheet"] = True
            # Detect specific formula types
            if 'VLOOKUP' in formula_str.upper():
                formula_info["type"] = "VLOOKUP"
            elif 'XLOOKUP' in formula_str.upper():
                formula_info["type"] = "XLOOKUP"
            elif 'INDEX' in formula_str.upper() and 'MATCH' in formula_str.upper():
                formula_info["type"] = "INDEX-MATCH"
            elif 'INDIRECT' in formula_str.upper():
                formula_info["type"] = "INDIRECT"
            else:
                formula_info["type"] = "REFERENCE"
            
            for ref in simple_refs:
                sheet_name = ref[0].strip("'")
                if sheet_name not in [r.get("sheet", "") for r in formula_info["references"]]:
                    formula_info["references"].append({"sheet": sheet_name, "cell": ref[1]})
        
        return formula_info
    
    def convert_value(self, value: Any) -> Any:
        """Convert value to appropriate type"""
        if value is None:
            return None
        
        if isinstance(value, datetime):
            return value.strftime("%Y-%m-%d")
        
        if isinstance(value, bool):
            return value
        
        if isinstance(value, (int, float)):
            return value
        
        if isinstance(value, str):
            value = value.strip()
            if not value:
                return None
            return value
        
        return str(value)
    
    def extract_sheet_data(self, sheet_name: str) -> Dict[str, Any]:
        """Extract all data from a single sheet"""
        sheet = self.workbook[sheet_name]
        sheet_values = self.workbook_data_only[sheet_name]
        
        sheet_data = {
            "name": sheet_name,
            "headers": [],
            "data": [],
            "formulas": [],
            "merged_cells": [],
            "dimensions": {
                "rows": 0,
                "columns": 0
            }
        }
        
        # Detect table range
        min_row, max_row, min_col, max_col = self.detect_table_range(sheet)
        
        if min_row is None:
            return sheet_data
        
        sheet_data["dimensions"]["rows"] = (max_row - min_row + 1)
        sheet_data["dimensions"]["columns"] = (max_col - min_col + 1) if max_col else 0
        
        # Extract headers
        
        sheet_data["headers"] = self.extract_headers(sheet, min_row, min_col, max_col)
        
        # Extract data rows
        row_count = 0
        formula_count = 0
        
        for row_idx, (row_formulas, row_values) in enumerate(
            zip(
                sheet.iter_rows(min_row=min_row + 1, max_row=max_row, min_col=min_col, max_col=max_col),
                sheet_values.iter_rows(min_row=min_row + 1, max_row=max_row, min_col=min_col, max_col=max_col)
            ),
            start=min_row + 1
        ):
            row_data = {}
            row_formula_info = {}
            has_data = False
            
            for col_idx, (cell_form, cell_val) in enumerate(zip(row_formulas, row_values)):
                header = sheet_data["headers"][col_idx] if col_idx < len(sheet_data["headers"]) else f"Column_{col_idx + min_col}"
                
                # Check for formula (limit scanning)
                if formula_count < MAX_FORMULA_SCAN and cell_form.value and isinstance(cell_form.value, str) and cell_form.value.startswith('='):
                    formula_count += 1
                    formula_info = self.parse_formula(cell_form.value)
                    formula_info["cell"] = cell_form.coordinate
                    formula_info["formula"] = cell_form.value
                    
                    if formula_info["cross_sheet"]:
                        self.relationships.append({
                            "from_sheet": sheet_name,
                            "from_cell": cell_form.coordinate,
                            "formula_type": formula_info["type"],
                            "references": formula_info["references"]
                        })
                    
                    row_formula_info[header] = formula_info
                
                # Get computed value
                converted_value = self.convert_value(cell_val.value)
                row_data[header] = converted_value
                
                if converted_value is not None:
                    has_data = True
            
            if has_data:
                sheet_data["data"].append(row_data)
                if row_formula_info:
                    sheet_data["formulas"].append({
                        "row": row_idx,
                        "formulas": row_formula_info
                    })
            
            row_count += 1
        
        return sheet_data
    
    def detect_primary_keys(self) -> Dict[str, List[str]]:
        """Detect potential primary keys in each sheet"""
        primary_keys = {}
        
        for sheet_name, sheet_data in self.sheets_data.items():
            headers = sheet_data["headers"]
            data = sheet_data["data"]
            
            if not data or not headers:
                continue
            
            # Sample up to 100 rows for key detection
            sample_data = data[:100]
            
            for header in headers:
                values = [row.get(header) for row in sample_data if row.get(header) is not None]
                if len(values) == len(set(values)) and len(values) >= 3:
                    # Most values are unique - potential primary key
                    primary_keys.setdefault(sheet_name, []).append(header)
        
        return primary_keys
    
    def detect_foreign_keys(self, primary_keys: Dict[str, List[str]]) -> List[Dict[str, Any]]:
        """Detect potential foreign key relationships"""
        foreign_keys = []
        
        for sheet_name, sheet_data in self.sheets_data.items():
            headers = sheet_data["headers"]
            data = sheet_data["data"]
            
            for other_sheet, pk_list in primary_keys.items():
                if other_sheet == sheet_name:
                    continue
                
                for pk in pk_list:
                    if pk in headers:
                        ref_values = set(
                            str(row.get(pk)) for row in self.sheets_data[other_sheet]["data"][:100]
                            if row.get(pk) is not None
                        )
                        current_values = set(
                            str(row.get(pk)) for row in data[:100]
                            if row.get(pk) is not None
                        )
                        
                        if current_values and current_values.issubset(ref_values) and len(ref_values) > 0:
                            foreign_keys.append({
                                "from_sheet": sheet_name,
                                "from_column": pk,
                                "to_sheet": other_sheet,
                                "to_column": pk,
                                "relationship": "many-to-one"
                            })
        
        return foreign_keys
    
    def extract_all_sheets(self) -> Dict[str, Any]:
        """Extract data from all sheets"""
        if not self.load_workbook():
            return {"error": "Failed to load workbook", "warnings": self.warnings}
        
        sheet_names = self.workbook.sheetnames
        
        # Extract each sheet
        for sheet_name in sheet_names:
            try:
                self.sheets_data[sheet_name] = self.extract_sheet_data(sheet_name)
            except Exception as e:
                self.warnings.append(f"Error extracting sheet '{sheet_name}': {str(e)}")
        

        
        # Detect relationships
        primary_keys = self.detect_primary_keys()
        foreign_keys = self.detect_foreign_keys(primary_keys)
        
        # Build result
        result = {
            "records": [],
            "sheets": {},
            "metadata": {
                "source_file": os.path.basename(self.file_path),
                "source_sheets": list(self.sheets_data.keys()),
                "extraction_timestamp": datetime.now().isoformat(),
                "total_sheets": len(self.sheets_data),
                "total_records": sum(len(s["data"]) for s in self.sheets_data.values())
            },
            "schema": {
                "primary_keys": primary_keys,
                "foreign_keys": foreign_keys,
                "formula_relationships": self.relationships
            },
            "warnings": self.warnings
        }
        
        # Include per-sheet data
        for sheet_name, sheet_data in self.sheets_data.items():
            result["sheets"][sheet_name] = {
                "headers": sheet_data["headers"],
                "record_count": len(sheet_data["data"]),
                "merged_cells": sheet_data["merged_cells"],
                "formulas": sheet_data["formulas"]
            }
            
            for row in sheet_data["data"]:
                record = {
                    "_source_sheet": sheet_name,
                    **row
                }
                result["records"].append(record)
        
        return result


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No file path provided"}))
        sys.exit(1)
    
    file_path = sys.argv[1]
    
    if not os.path.exists(file_path):
        print(json.dumps({"error": f"File not found: {file_path}"}))
        sys.exit(1)
    
    try:
        engine = ExcelExtractionEngine(file_path)
        result = engine.extract_all_sheets()
        print(json.dumps(result, default=str, ensure_ascii=False))
    except Exception as e:
        error_result = {
            "error": str(e),
            "traceback": traceback.format_exc()
        }
        print(json.dumps(error_result))
        sys.exit(1)


if __name__ == "__main__":
    main()
