import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  CertificateFormFieldDef,
  ConflictCandidate,
} from '../../db/schema.ts';

export interface SourceDocumentInput {
  id: number;
  title: string;
  originalFilename: string;
  categorySlug: string | null;
  extractedText: string | null;
  docSummary: string | null;
}

export interface ExtractedFieldProposal {
  fieldKey: string;
  fieldLabel: string;
  extractedValue: string | null;
  sourceDocumentId: number | null;
  sourceDocumentTitle: string | null;
  extractionStatus: 'extracted' | 'uncertain' | 'conflicting' | 'missing';
  confidenceScore: number | null;
  conflictCandidates: ConflictCandidate[] | null;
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

function extractHeuristicFieldsFromText(
  text: string,
  fields: CertificateFormFieldDef[]
): Record<string, { value: string; confidence: number }> {
  const found: Record<string, { value: string; confidence: number }> = {};
  if (!text || text.trim().length === 0) return found;

  const patterns: Record<string, RegExp[]> = {
    applicantName: [
      /(?:Applicant Name|Holder Name|Full Name|Name)[ \t]*[:\-][ \t]*([A-Za-z. ]{2,60})/i,
    ],
    dateOfBirth: [
      /(?:Date of Birth|DOB|Birth Date)[ \t]*[:\-][ \t]*([0-9]{1,2}[\/\-][0-9]{1,2}[\/\-][0-9]{2,4}|[0-9]{1,2}[ \t]+[A-Za-z]+[ \t]+[0-9]{4})/i,
    ],
    parentOrGuardianName: [
      /(?:Father|Mother|Guardian|Parent|Spouse)(?:[ \t]*Name)?[ \t]*[:\-][ \t]*([A-Za-z. ]{2,60})/i,
    ],
    communityClaimed: [
      /(?:Community|Caste|Category)[ \t]*[:\-][ \t]*([A-Za-z0-9 \/()\-]{2,50})/i,
    ],
    annualFamilyIncome: [
      /(?:Annual Family Income|Annual Income|Total Income)[ \t]*[:\-][ \t]*([A-Za-z0-9,. ₹]{2,40})/i,
    ],
    occupation: [
      /(?:Occupation|Income Source|Employment)[ \t]*[:\-][ \t]*([A-Za-z0-9, \/\-]{2,50})/i,
    ],
    yearsOfResidence: [
      /(?:Years of Residence|Residence Duration|Duration)[ \t]*[:\-][ \t]*([0-9]+(?:[ \t]*(?:Years?|yrs?))?)/i,
    ],
    birthPlace: [
      /(?:Place of Birth|Birth Place)[ \t]*[:\-][ \t]*([A-Za-z, ]{2,60})/i,
    ],
    residentialAddress: [
      /(?:Residential Address|Permanent Address|Address)[ \t]*[:\-][ \t]*([^\r\n]{5,140})/i,
    ],
    district: [
      /(?:Residence District|District)[ \t]*[:\-][ \t]*([A-Za-z ]{3,40})/i,
    ],
    talukOrVillage: [
      /(?:Taluk|Village|Town)[ \t]*[:\-][ \t]*([A-Za-z ]{2,40})/i,
    ],
    purposeOfCertificate: [
      /(?:Purpose(?:[ \t]*of[ \t]*Certificate)?)[ \t]*[:\-][ \t]*([^\r\n]{3,80})/i,
    ],
  };

  for (const field of fields) {
    const regexList = patterns[field.fieldKey] ?? [];
    for (const rx of regexList) {
      const m = text.match(rx);
      if (m && m[1]) {
        const cleaned = m[1]
          .replace(/\(Synthetic.*?\)/gi, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (cleaned.length >= 2) {
          found[field.fieldKey] = { value: cleaned, confidence: 76 };
          break;
        }
      }
    }
  }

  return found;
}

async function extractWithGeminiForDoc(
  ai: GoogleGenAI,
  doc: SourceDocumentInput,
  relevantFields: CertificateFormFieldDef[]
): Promise<Record<string, { value: string; confidence: number }>> {
  const textCorpus = [doc.extractedText, doc.docSummary]
    .filter(Boolean)
    .join('\n')
    .trim();

  if (!textCorpus || relevantFields.length === 0) return {};

  const fieldGuide = relevantFields
    .map((f) => `- ${f.fieldKey} (${f.labelEn})`)
    .join('\n');

  const aiCall = ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents:
      `Extract ONLY values explicitly written in this document text.\n` +
      `Document Title: ${doc.title}\n` +
      `Document Text:\n${textCorpus.slice(0, 3000)}\n\n` +
      `Target Fields:\n${fieldGuide}\n\n` +
      `STRICT RULES: Never invent, guess, or assume values not written in the document text. Omit any field not explicitly visible.`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          extractedItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                fieldKey: { type: Type.STRING },
                value: { type: Type.STRING },
                confidence: { type: Type.INTEGER },
              },
              required: ['fieldKey', 'value', 'confidence'],
            },
          },
        },
        required: ['extractedItems'],
      },
    },
  });

  const response = await Promise.race([
    aiCall,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Gemini field extraction timed out')), 8000)
    ),
  ]);

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    extractedItems?: Array<{
      fieldKey?: string;
      value?: string;
      confidence?: number;
    }>;
  };

  const out: Record<string, { value: string; confidence: number }> = {};
  for (const item of parsed.extractedItems ?? []) {
    if (
      item.fieldKey &&
      item.value &&
      item.value.trim().length > 0 &&
      !/^(unknown|n\/a|null|none|not specified)$/i.test(item.value.trim())
    ) {
      out[item.fieldKey] = {
        value: item.value.trim().slice(0, 200),
        confidence: Math.min(100, Math.max(25, Number(item.confidence ?? 80))),
      };
    }
  }
  return out;
}

export async function extractInformationFromRelevantDocs(params: {
  relevantDocs: SourceDocumentInput[];
  formFields: CertificateFormFieldDef[];
  allowAi: boolean;
}): Promise<{
  proposals: ExtractedFieldProposal[];
  usedAi: boolean;
}> {
  const { relevantDocs, formFields, allowAi } = params;
  const ai = allowAi ? getGeminiClient() : null;
  let usedAi = false;

  // Map fieldKey -> array of candidate extractions from different source documents
  const candidatesByField = new Map<
    string,
    Array<{
      value: string;
      confidence: number;
      documentId: number;
      documentTitle: string;
    }>
  >();

  for (const doc of relevantDocs) {
    const targetFields = formFields.filter(
      (f) =>
        !doc.categorySlug ||
        f.sourceCategorySlugs.includes(doc.categorySlug) ||
        f.sourceCategorySlugs.length === 0
    );

    const textCorpus = [doc.extractedText, doc.docSummary]
      .filter(Boolean)
      .join('\n');

    let docExtracted = extractHeuristicFieldsFromText(textCorpus, targetFields);

    if (ai && textCorpus.trim().length > 0) {
      try {
        const aiExtracted = await extractWithGeminiForDoc(ai, doc, targetFields);
        if (Object.keys(aiExtracted).length > 0) {
          usedAi = true;
          docExtracted = { ...docExtracted, ...aiExtracted };
        }
      } catch (err) {
        console.warn('Gemini field extraction fell back to deterministic parser:', err);
      }
    }

    for (const [fieldKey, result] of Object.entries(docExtracted)) {
      const list = candidatesByField.get(fieldKey) ?? [];
      list.push({
        value: result.value,
        confidence: result.confidence,
        documentId: doc.id,
        documentTitle: doc.title,
      });
      candidatesByField.set(fieldKey, list);
    }
  }

  const proposals: ExtractedFieldProposal[] = formFields.map((field) => {
    const candidates = candidatesByField.get(field.fieldKey) ?? [];

    if (candidates.length === 0) {
      return {
        fieldKey: field.fieldKey,
        fieldLabel: field.labelEn,
        extractedValue: null,
        sourceDocumentId: null,
        sourceDocumentTitle: null,
        extractionStatus: 'missing',
        confidenceScore: null,
        conflictCandidates: null,
      };
    }

    // Deduplicate normalized values to detect genuine conflicts across documents
    const uniqueByNormalized = new Map<string, typeof candidates[0]>();
    for (const c of candidates) {
      const norm = c.value.toLowerCase().replace(/\s+/g, ' ').trim();
      if (!uniqueByNormalized.has(norm)) {
        uniqueByNormalized.set(norm, c);
      }
    }

    const distinctValues = Array.from(uniqueByNormalized.values());
    if (distinctValues.length > 1) {
      return {
        fieldKey: field.fieldKey,
        fieldLabel: field.labelEn,
        extractedValue: distinctValues[0].value,
        sourceDocumentId: distinctValues[0].documentId,
        sourceDocumentTitle: distinctValues[0].documentTitle,
        extractionStatus: 'conflicting',
        confidenceScore: distinctValues[0].confidence,
        conflictCandidates: distinctValues.map((d) => ({
          value: d.value,
          documentId: d.documentId,
          documentTitle: d.documentTitle,
        })),
      };
    }

    const chosen = distinctValues[0];
    return {
      fieldKey: field.fieldKey,
      fieldLabel: field.labelEn,
      extractedValue: chosen.value,
      sourceDocumentId: chosen.documentId,
      sourceDocumentTitle: chosen.documentTitle,
      extractionStatus: chosen.confidence < 65 ? 'uncertain' : 'extracted',
      confidenceScore: chosen.confidence,
      conflictCandidates: null,
    };
  });

  return { proposals, usedAi };
}
