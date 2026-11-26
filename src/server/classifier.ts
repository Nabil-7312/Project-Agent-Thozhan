import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface CategoryOption {
  slug: string;
  nameEn: string;
  nameTa: string;
  description: string;
}

export interface ClassificationResult {
  categorySlug: string;
  suggestedTitle: string;
  confidenceScore: number;
  usedAi: boolean;
  reason: string;
}

const KEYWORD_RULES: Array<{ slug: string; keywords: string[]; label: string }> = [
  {
    slug: 'income-revenue',
    keywords: ['income', 'salary', 'revenue', 'annual income', 'form 16', 'varumanam', 'tahsildar income'],
    label: 'Income Certificate',
  },
  {
    slug: 'residence-nativity',
    keywords: ['nativity', 'residence', 'domicile', 'address', 'eb bill', 'electricity', 'water bill', 'rental'],
    label: 'Residence / Nativity Document',
  },
  {
    slug: 'community-caste',
    keywords: ['community', 'caste', 'first graduate', 'obc', 'bc', 'mbc', 'sc', 'st', 'samooga'],
    label: 'Community Certificate',
  },
  {
    slug: 'education',
    keywords: ['marksheet', 'sslc', 'hsc', 'degree', 'diploma', 'transfer certificate', 'bonafide', 'school', 'college', 'exam'],
    label: 'Education Certificate',
  },
  {
    slug: 'land-property',
    keywords: ['patta', 'chitta', 'adangal', 'encumbrance', 'ec ', 'land', 'survey', 'fmb', 'property'],
    label: 'Land / Patta Record',
  },
  {
    slug: 'welfare-pension',
    keywords: ['ration', 'family card', 'smart card', 'pension', 'welfare', 'labour', 'magalir', 'oap'],
    label: 'Welfare / Family Card',
  },
  {
    slug: 'identity',
    keywords: ['identity', 'voter', 'epic', 'pan ', 'passport', 'driving', 'licence', 'license', 'citizen id', 'synthetic id'],
    label: 'Citizen Identity Document',
  },
];

function cleanBaseTitle(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '');
  const spaced = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!spaced) return 'Civic Document';
  return spaced
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .slice(0, 80);
}

function deterministicClassify(
  extractedText: string,
  originalFilename: string,
  hintCategorySlug?: string
): ClassificationResult {
  if (hintCategorySlug && hintCategorySlug !== 'auto') {
    return {
      categorySlug: hintCategorySlug,
      suggestedTitle: cleanBaseTitle(originalFilename),
      confidenceScore: 90,
      usedAi: false,
      reason: 'Assigned based on your selected document category.',
    };
  }

  const corpus = `${originalFilename} ${extractedText}`.toLowerCase();
  for (const rule of KEYWORD_RULES) {
    if (rule.keywords.some((kw) => corpus.includes(kw))) {
      return {
        categorySlug: rule.slug,
        suggestedTitle: cleanBaseTitle(originalFilename),
        confidenceScore: 78,
        usedAi: false,
        reason: `Matched document keywords for ${rule.label}.`,
      };
    }
  }

  return {
    categorySlug: 'other',
    suggestedTitle: cleanBaseTitle(originalFilename),
    confidenceScore: 55,
    usedAi: false,
    reason: 'Stored under Other Civic Documents; you can recategorize anytime.',
  };
}

export async function classifyDocumentContent(params: {
  extractedText: string;
  originalFilename: string;
  categories: CategoryOption[];
  hintCategorySlug?: string;
  allowAi: boolean;
}): Promise<ClassificationResult> {
  const { extractedText, originalFilename, categories, hintCategorySlug, allowAi } = params;

  if (hintCategorySlug && hintCategorySlug !== 'auto') {
    const valid = categories.some((c) => c.slug === hintCategorySlug);
    if (valid) {
      return deterministicClassify(extractedText, originalFilename, hintCategorySlug);
    }
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!allowAi || !apiKey || apiKey.trim().length < 10 || apiKey === 'MY_GEMINI_API_KEY') {
    return deterministicClassify(extractedText, originalFilename);
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const allowedSlugs = categories.map((c) => c.slug);
    const categoryGuide = categories
      .map((c) => `- ${c.slug}: ${c.nameEn} (${c.description})`)
      .join('\n');

    const aiCall = ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents:
        `Classify this Tamil Nadu citizen document into exactly one category slug.\n\n` +
        `Categories:\n${categoryGuide}\n\n` +
        `Original Filename: ${originalFilename}\n` +
        `Extracted Text Snippet:\n${extractedText.slice(0, 2000)}\n\n` +
        `Do not invent missing facts. Suggest a concise, clean document title in Title Case.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            categorySlug: { type: Type.STRING },
            suggestedTitle: { type: Type.STRING },
            confidenceScore: { type: Type.INTEGER },
            reason: { type: Type.STRING },
          },
          required: ['categorySlug', 'suggestedTitle', 'confidenceScore', 'reason'],
        },
      },
    });

    const response = await Promise.race([
      aiCall,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini classification timed out')), 6000)
      ),
    ]);

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<ClassificationResult>;
    const validSlug =
      parsed.categorySlug && allowedSlugs.includes(parsed.categorySlug)
        ? parsed.categorySlug
        : 'other';

    return {
      categorySlug: validSlug,
      suggestedTitle:
        parsed.suggestedTitle && parsed.suggestedTitle.trim().length > 0
          ? parsed.suggestedTitle.trim().slice(0, 80)
          : cleanBaseTitle(originalFilename),
      confidenceScore: Math.min(100, Math.max(20, Number(parsed.confidenceScore ?? 80))),
      usedAi: true,
      reason: parsed.reason?.trim() || 'Classified using Gemini document assistant.',
    };
  } catch (error) {
    console.warn('Gemini classification fallback triggered:', error);
    return deterministicClassify(extractedText, originalFilename);
  }
}
