import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export interface OcrResult {
  extractedText: string;
  summary: string;
  ocrProvider: 'gemini' | 'local-heuristic';
  notes: string | null;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length < 10 || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractFallbackPdfStrings(buffer: Buffer): string {
  const raw = buffer.toString('latin1');
  const matches = raw.match(/\(([^()\\]{3,120})\)/g) ?? [];
  const cleaned = matches
    .map((token) => token.slice(1, -1).replace(/[^\x20-\x7E]/g, ' ').trim())
    .filter((line) => line.length >= 3 && /[a-zA-Z0-9]/.test(line))
    .slice(0, 40);
  return cleaned.join(' ');
}

const GEMINI_TIMEOUT_MS = 8000;
const MAX_INLINE_OCR_BYTES = 3.5 * 1024 * 1024;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function runOcrExtraction(params: {
  buffer: Buffer;
  mimeType: string;
  originalFilename: string;
  allowAi: boolean;
}): Promise<OcrResult> {
  const { buffer, mimeType, originalFilename, allowAi } = params;

  const fallbackText =
    mimeType === 'application/pdf'
      ? extractFallbackPdfStrings(buffer)
      : '';

  const ai =
    allowAi && buffer.length <= MAX_INLINE_OCR_BYTES
      ? getGeminiClient()
      : null;

  if (!ai) {
    const combinedFallback =
      fallbackText.trim().length > 0
        ? fallbackText.trim().slice(0, 1500)
        : `Uploaded document file: ${originalFilename} (${mimeType}). Stored safely without AI text extraction.`;

    return {
      extractedText: combinedFallback,
      summary:
        fallbackText.trim().length > 0
          ? `PDF document (${originalFilename}) stored securely with local text index.`
          : `Document (${originalFilename}) stored safely in your private vault.`,
      ocrProvider: 'local-heuristic',
      notes: !allowAi
        ? 'AI OCR skipped based on your privacy consent preference.'
        : buffer.length > MAX_INLINE_OCR_BYTES
        ? 'Large document stored directly using fast local indexing.'
        : 'AI OCR unavailable right now; document saved using local fallback storage.',
    };
  }

  try {
    const base64Data = buffer.toString('base64');
    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            {
              text:
                'Read the visible text in this document accurately. ' +
                'Return a plain-text transcription of key headings and labels (maximum 180 words). ' +
                'Do NOT invent, guess, or fabricate any personal numbers, certificate IDs, or names that are not clearly visible.',
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      }),
      GEMINI_TIMEOUT_MS,
      'Gemini OCR'
    );

    const text = (response.text ?? '').trim();
    if (!text) {
      return {
        extractedText:
          fallbackText || `Document uploaded: ${originalFilename}.`,
        summary: `Stored ${originalFilename} securely in private vault.`,
        ocrProvider: 'local-heuristic',
        notes: 'Document saved; OCR returned no legible text blocks.',
      };
    }

    const firstSentence =
      text.split(/\n+/)[0]?.slice(0, 160) ||
      `Document ${originalFilename} processed successfully.`;

    return {
      extractedText: text.slice(0, 4000),
      summary: firstSentence,
      ocrProvider: 'gemini',
      notes: 'Text identified cleanly using Gemini OCR.',
    };
  } catch (error) {
    console.warn('Gemini OCR unavailable, using deterministic fallback:', error);
    return {
      extractedText:
        fallbackText || `Uploaded document: ${originalFilename} (${mimeType}).`,
      summary: `Document ${originalFilename} safely stored in private vault.`,
      ocrProvider: 'local-heuristic',
      notes: 'Stored safely with local fallback while AI OCR was unavailable.',
    };
  }
}
