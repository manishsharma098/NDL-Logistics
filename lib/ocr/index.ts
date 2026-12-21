import "server-only";
import os from "os";
import path from "path";
import { createWorker, PSM, type Worker } from "tesseract.js";
import { httpOcrSchema } from "@/lib/validations";
import { roundConfidence } from "@/lib/utils";
import { parseOdometer, type OcrExtraction } from "@/lib/ocr/parse";

let workerPromise: Promise<Worker> | null = null;
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>) {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function getWorker() {
  if (!workerPromise) {
    const pending = createWorker("eng", 1, {
      cachePath: path.join(os.tmpdir(), "ndl-tesseract"),
      errorHandler: () => undefined,
    }).then(async (worker) => {
      await worker.setParameters({
        tessedit_char_whitelist: "0123456789",
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        user_defined_dpi: "300",
      });
      return worker;
    });
    workerPromise = pending;
    pending.catch(() => {
      workerPromise = null;
    });
  }
  return workerPromise;
}

async function recognizeWithTesseract(image: Buffer): Promise<OcrExtraction> {
  return enqueue(async () => {
    const worker = await getWorker();
    const result = await worker.recognize(image);
    const words = (result.data.blocks ?? []).flatMap((block) =>
      block.paragraphs.flatMap((paragraph) =>
        paragraph.lines.flatMap((line) =>
          line.words.map((word) => ({ text: word.text, confidence: word.confidence })),
        ),
      ),
    );
    return parseOdometer(result.data.text ?? "", words);
  });
}

async function recognizeWithHttp(image: Buffer): Promise<OcrExtraction> {
  const endpoint = process.env.OCR_HTTP_URL;
  if (!endpoint) throw new Error("OCR endpoint is not configured");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(process.env.OCR_HTTP_TOKEN ? { authorization: `Bearer ${process.env.OCR_HTTP_TOKEN}` } : {}),
    },
    body: JSON.stringify({ image: image.toString("base64") }),
  });
  if (!response.ok) throw new Error("OCR provider failed");
  const parsed = httpOcrSchema.safeParse(await response.json());
  if (!parsed.success || (parsed.data.reading == null && parsed.data.confidence > 0)) {
    return { value: null, confidence: 0, rawText: "" };
  }
  return {
    value: parsed.data.reading,
    confidence: roundConfidence(parsed.data.confidence),
    rawText: parsed.data.rawText.slice(0, 180),
  };
}

export async function extractOdometer(image: Buffer): Promise<OcrExtraction> {
  try {
    if (process.env.OCR_PROVIDER === "http") return await recognizeWithHttp(image);
    return await recognizeWithTesseract(image);
  } catch (error) {
    console.error("Odometer OCR failed", error instanceof Error ? error.message : "unknown");
    return { value: null, confidence: 0, rawText: "" };
  }
}
