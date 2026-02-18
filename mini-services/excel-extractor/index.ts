import { serve } from "bun";
import { spawn } from "child_process";
import { writeFileSync, unlinkSync, existsSync, mkdirSync, readFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

const PORT = 3002;
const UPLOAD_DIR = join(tmpdir(), "excel-uploads");

// Ensure upload directory exists
if (!existsSync(UPLOAD_DIR)) {
  mkdirSync(UPLOAD_DIR, { recursive: true });
}

console.log(`Excel Extraction Service starting on port ${PORT}...`);

// Async function to run Python extraction with better error handling
async function runExtraction(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const scriptPath = join(import.meta.dir, "extract_engine.py");
    const process = spawn("c:/PROGRAM FILES/PYTHON314/python.exe", [scriptPath, filePath], {
      timeout: 300000, // 5 minutes
      maxBuffer: 100 * 1024 * 1024, // 100MB buffer
    });

    let stdout = "";
    let stderr = "";
    let timeoutId: Timer | null = null;

    // Additional timeout check
    timeoutId = setTimeout(() => {
      process.kill();
      reject(new Error("Extraction timed out (5 minutes). File may be too large."));
    }, 300000);

    process.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    process.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    process.on("close", (code, signal) => {
      if (timeoutId) clearTimeout(timeoutId);
      
      if (signal === "SIGKILL" || signal === "SIGTERM") {
        reject(new Error("Process was killed. File may be too large or complex."));
      } else if (code === 0) {
        resolve(stdout);
      } else {
        console.error("Python extraction failed:");
        console.error("Exit code:", code);
        console.error("STDERR:", stderr);
        console.error("STDOUT:", stdout);
        reject(new Error(stderr || `Process exited with code ${code}`));
      }
    });

    process.on("error", (err) => {
      if (timeoutId) clearTimeout(timeoutId);
      reject(err);
    });
  });
}

// Async function to run Python export
async function runExport(jsonFilePath: string, outputPath: string, sheets: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const scriptPath = join(import.meta.dir, "export_engine.py");
    const args = [scriptPath, jsonFilePath, outputPath, ...sheets];
    const process = spawn("c:/PROGRAM FILES/PYTHON314/python.exe", args, {
      timeout: 120000, // 2 minutes
    });

    let stdout = "";
    let stderr = "";

    process.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    process.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    process.on("close", (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(stderr || `Process exited with code ${code}`));
      }
    });

    process.on("error", (err) => {
      reject(err);
    });
  });
}

serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);

    // Handle CORS preflight
    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        },
      });
    }

    // Health check endpoint
    if (url.pathname === "/health") {
      return Response.json({ status: "ok", service: "excel-extractor", port: PORT });
    }

    // Extract endpoint
    if (url.pathname === "/extract" && req.method === "POST") {
      let tempFilePath: string | null = null;

      try {
        const formData = await req.formData();
        const file = formData.get("file") as File;

        if (!file) {
          return Response.json({ error: "No file provided" }, { status: 400 });
        }

        // Validate file type
        const fileName = file.name.toLowerCase();
        const isValidExtension = fileName.endsWith(".xlsx") || fileName.endsWith(".xls");

        if (!isValidExtension) {
          return Response.json(
            { error: "Invalid file type. Please upload an Excel file (.xlsx or .xls)" },
            { status: 400 }
          );
        }

        // Check file size (limit to 50MB)
        if (file.size > 50 * 1024 * 1024) {
          return Response.json(
            { error: "File too large. Maximum size is 50MB." },
            { status: 400 }
          );
        }

        // Save file temporarily
        const timestamp = Date.now();
        tempFilePath = join(UPLOAD_DIR, `${timestamp}_${file.name}`);
        const arrayBuffer = await file.arrayBuffer();
        writeFileSync(tempFilePath, Buffer.from(arrayBuffer));

        console.log(`Processing file: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`);

        // Run Python extraction
        const result = await runExtraction(tempFilePath);

        // Clean up temp file
        if (tempFilePath) {
          try {
            unlinkSync(tempFilePath);
          } catch (e) {
            console.warn("Failed to delete temp file:", e);
          }
        }

        // Parse and return result
        const extractionResult = JSON.parse(result);

        console.log(`Extraction complete: ${extractionResult.metadata?.total_records || 0} records from ${extractionResult.metadata?.total_sheets || 0} sheets`);

        return Response.json({
          success: true,
          ...extractionResult,
        });
      } catch (error: any) {
        console.error("Extraction error:", error.message);

        // Clean up temp file on error
        if (tempFilePath) {
          try {
            unlinkSync(tempFilePath);
          } catch (e) {
            // Ignore cleanup errors
          }
        }

        return Response.json(
          {
            error: error.message || "Failed to extract data from Excel file",
          },
          { status: 500 }
        );
      }
    }

    // Export to Excel endpoint
    if (url.pathname === "/export" && req.method === "POST") {
      let jsonFilePath: string | null = null;
      let outputFilePath: string | null = null;

      try {
        const body = await req.json();
        const { data, sheets, filename } = body;

        if (!data) {
          return Response.json({ error: "No data provided" }, { status: 400 });
        }

        const timestamp = Date.now();
        jsonFilePath = join(UPLOAD_DIR, `${timestamp}_data.json`);
        outputFilePath = join(UPLOAD_DIR, `${timestamp}_${filename || "export.xlsx"}`);

        // Write JSON data to temp file
        writeFileSync(jsonFilePath, JSON.stringify(data));

        console.log(`Exporting ${sheets?.length || 'all'} sheets to Excel...`);

        // Run Python export
        const result = await runExport(jsonFilePath, outputFilePath, sheets || []);
        const exportResult = JSON.parse(result);

        // Read the generated Excel file
        const excelBuffer = readFileSync(outputFilePath);

        // Clean up temp files
        try {
          if (jsonFilePath) unlinkSync(jsonFilePath);
          if (outputFilePath) unlinkSync(outputFilePath);
        } catch (e) {
          console.warn("Failed to delete temp files:", e);
        }

        // Return the Excel file
        return new Response(excelBuffer, {
          headers: {
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": `attachment; filename="${filename || "export.xlsx"}"`,
          },
        });
      } catch (error: any) {
        console.error("Export error:", error.message);

        // Clean up temp files on error
        try {
          if (jsonFilePath) unlinkSync(jsonFilePath);
          if (outputFilePath) unlinkSync(outputFilePath);
        } catch (e) {
          // Ignore cleanup errors
        }

        return Response.json(
          { error: error.message || "Failed to export to Excel" },
          { status: 500 }
        );
      }
    }

    return Response.json({ error: "Not found" }, { status: 404 });
  },
});

console.log(`Excel Extraction Service running on port ${PORT}`);
