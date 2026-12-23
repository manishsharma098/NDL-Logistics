import { roundConfidence } from "@/lib/utils";

export type OcrExtraction = {
  value: number | null;
  confidence: number;
  rawText: string;
};

export function parseOdometer(
  text: string,
  words: { text: string; confidence: number }[],
): OcrExtraction {
  const rawText = text.replace(/\s+/g, " ").trim().slice(0, 180);
  const candidates = words
    .map((word) => ({
      digits: word.text.replace(/\D/g, ""),
      confidence: word.confidence,
    }))
    .filter((word) => word.digits.length >= 4 && word.digits.length <= 7);

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.confidence - a.confidence || b.digits.length - a.digits.length);
    const best = candidates[0];
    return {
      value: Number(best.digits),
      confidence: roundConfidence(best.confidence / 100),
      rawText,
    };
  }

  const sequences = rawText.match(/\d{4,7}/g) ?? [];
  if (sequences.length > 0) {
    sequences.sort((a, b) => b.length - a.length);
    return { value: Number(sequences[0]), confidence: 0.45, rawText };
  }

  const compact = rawText.replace(/\D/g, "");
  if (compact.length >= 4 && compact.length <= 7) {
    return { value: Number(compact), confidence: 0.4, rawText };
  }

  return { value: null, confidence: 0, rawText };
}
