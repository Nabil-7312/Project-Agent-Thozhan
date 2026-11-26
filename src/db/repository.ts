import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  documentCategories,
  documentProcessingStatuses,
  documents,
  userConsentRecords,
  userProfiles,
} from './schema.ts';

export const DEFAULT_CATEGORIES = [
  {
    slug: 'identity',
    nameEn: 'Identity & Citizen ID',
    nameTa: 'அடையாள ஆவணங்கள்',
    description: 'Voter ID, PAN Card, Driving Licence, Passport, or synthetic citizen ID proofs.',
    acceptedExamples: 'Voter ID, PAN, Passport, Driving Licence',
    sortOrder: 1,
  },
  {
    slug: 'residence-nativity',
    nameEn: 'Residence & Nativity',
    nameTa: 'இருப்பிட மற்றும் பூர்வீக சான்றிதழ்',
    description: 'Nativity Certificate, Residence Certificate, EB / Water Bill, or Rental Proof.',
    acceptedExamples: 'Nativity Certificate, Residence Proof, Utility Bill',
    sortOrder: 2,
  },
  {
    slug: 'income-revenue',
    nameEn: 'Income & Revenue',
    nameTa: 'வருமான சான்றிதழ்',
    description: 'Tamil Nadu Revenue Department Income Certificate, Salary Slip, or Form 16.',
    acceptedExamples: 'Income Certificate, Salary Statement',
    sortOrder: 3,
  },
  {
    slug: 'community-caste',
    nameEn: 'Community Certificate',
    nameTa: 'சாதி / சமூக சான்றிதழ்',
    description: 'Issued Community / Caste Certificate required for scholarships and welfare schemes.',
    acceptedExamples: 'Community Certificate, First Graduate Certificate',
    sortOrder: 4,
  },
  {
    slug: 'education',
    nameEn: 'Education & Marksheets',
    nameTa: 'கல்வி சான்றிதழ்கள்',
    description: '10th / 12th Marksheets, Transfer Certificate (TC), Degree, and Bonafide letters.',
    acceptedExamples: 'SSLC, HSC Marksheet, Transfer Certificate, Degree',
    sortOrder: 5,
  },
  {
    slug: 'land-property',
    nameEn: 'Land & Patta Records',
    nameTa: 'பட்டா / நில ஆவணங்கள்',
    description: 'Patta, Chitta, Adangal, A-Register extracts, and Encumbrance Certificates.',
    acceptedExamples: 'Patta, Chitta, Adangal, Encumbrance Certificate',
    sortOrder: 6,
  },
  {
    slug: 'welfare-pension',
    nameEn: 'Welfare & Family Card',
    nameTa: 'நலத்திட்டம் & குடும்ப அட்டை',
    description: 'Smart Ration Card, Old Age Pension, Widow / Disability Pension, and Welfare IDs.',
    acceptedExamples: 'Smart Family Card, Pension Order, Labour Card',
    sortOrder: 7,
  },
  {
    slug: 'other',
    nameEn: 'Other Civic Documents',
    nameTa: 'பிற ஆவணங்கள்',
    description: 'Birth/Marriage certificates, receipts, and miscellaneous official records.',
    acceptedExamples: 'Birth Certificate, Legal Heir, General Receipt',
    sortOrder: 8,
  },
] as const;

let categoriesSeeded = false;

export async function ensureCategoriesSeeded() {
  if (categoriesSeeded) {
    return;
  }
  try {
    for (const cat of DEFAULT_CATEGORIES) {
      await db
        .insert(documentCategories)
        .values({
          slug: cat.slug,
          nameEn: cat.nameEn,
          nameTa: cat.nameTa,
          description: cat.description,
          acceptedExamples: cat.acceptedExamples,
          sortOrder: cat.sortOrder,
        })
        .onConflictDoNothing({ target: documentCategories.slug });
    }
    categoriesSeeded = true;
  } catch (error) {
    console.error('Failed to seed document categories:', error);
    throw new Error('Failed to load document categories.', { cause: error });
  }
}

export async function getAllCategories() {
  try {
    await ensureCategoriesSeeded();
    return await db
      .select()
      .from(documentCategories)
      .orderBy(documentCategories.sortOrder);
  } catch (error) {
    console.error('Database query failed in getAllCategories:', error);
    throw new Error('Failed to retrieve document categories.', { cause: error });
  }
}

export async function getOrCreateUserProfile(
  uid: string,
  email: string,
  displayName?: string
) {
  try {
    const safeName =
      displayName && displayName.trim().length > 0
        ? displayName.trim()
        : email.split('@')[0] || 'Tamil Nadu Citizen';

    const existing = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.uid, uid))
      .limit(1);

    if (existing.length > 0) {
      if (existing[0].email !== email) {
        const updated = await db
          .update(userProfiles)
          .set({ email, updatedAt: new Date() })
          .where(eq(userProfiles.uid, uid))
          .returning();
        return updated[0];
      }
      return existing[0];
    }

    const inserted = await db
      .insert(userProfiles)
      .values({
        uid,
        email,
        fullName: safeName,
        district: 'Chennai',
        preferredLanguage: 'en',
        onboardingCompleted: false,
      })
      .onConflictDoUpdate({
        target: userProfiles.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();

    const profile = inserted[0];

    // Seed initial default consent records for new user
    const consentTypes = ['vault_storage', 'ocr_processing', 'ai_classification'] as const;
    for (const consentType of consentTypes) {
      await db
        .insert(userConsentRecords)
        .values({
          userId: profile.id,
          consentType,
          granted: true,
          policyVersion: 'v1.0-phase1',
        })
        .onConflictDoNothing();
    }

    return profile;
  } catch (error) {
    console.error('Database query failed in getOrCreateUserProfile:', error);
    throw new Error('Failed to synchronize user profile.', { cause: error });
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    fullName?: string;
    phone?: string | null;
    district?: string;
    preferredLanguage?: 'en' | 'ta' | 'bilingual';
    onboardingCompleted?: boolean;
  }
) {
  try {
    const updateData: Partial<typeof userProfiles.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (updates.fullName !== undefined) updateData.fullName = updates.fullName;
    if (updates.phone !== undefined) updateData.phone = updates.phone;
    if (updates.district !== undefined) updateData.district = updates.district;
    if (updates.preferredLanguage !== undefined) {
      updateData.preferredLanguage = updates.preferredLanguage;
    }
    if (updates.onboardingCompleted !== undefined) {
      updateData.onboardingCompleted = updates.onboardingCompleted;
    }

    const rows = await db
      .update(userProfiles)
      .set(updateData)
      .where(eq(userProfiles.uid, uid))
      .returning();

    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in updateUserProfile:', error);
    throw new Error('Failed to update user profile.', { cause: error });
  }
}

export async function getUserConsents(userId: number) {
  try {
    return await db
      .select()
      .from(userConsentRecords)
      .where(eq(userConsentRecords.userId, userId));
  } catch (error) {
    console.error('Database query failed in getUserConsents:', error);
    throw new Error('Failed to retrieve consent records.', { cause: error });
  }
}

export async function upsertUserConsent(
  userId: number,
  consentType: 'vault_storage' | 'ocr_processing' | 'ai_classification',
  granted: boolean,
  userAgent?: string
) {
  try {
    const now = new Date();
    const rows = await db
      .insert(userConsentRecords)
      .values({
        userId,
        consentType,
        granted,
        policyVersion: 'v1.0-phase1',
        userAgent: userAgent ?? null,
        grantedAt: now,
        revokedAt: granted ? null : now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [userConsentRecords.userId, userConsentRecords.consentType],
        set: {
          granted,
          userAgent: userAgent ?? null,
          grantedAt: granted ? now : undefined,
          revokedAt: granted ? null : now,
          updatedAt: now,
        },
      })
      .returning();

    return rows[0];
  } catch (error) {
    console.error('Database query failed in upsertUserConsent:', error);
    throw new Error('Failed to update consent record.', { cause: error });
  }
}

export async function getUserStorageUsage(uid: string): Promise<number> {
  try {
    const res = await db
      .select({
        totalBytes: sql<number>`COALESCE(SUM(${documents.fileSizeBytes}), 0)::int`,
      })
      .from(documents)
      .where(eq(documents.ownerUid, uid));
    return res[0]?.totalBytes ?? 0;
  } catch (error) {
    console.error('Database query failed in getUserStorageUsage:', error);
    throw new Error('Failed to calculate storage usage.', { cause: error });
  }
}

export async function listUserDocuments(
  uid: string,
  filters?: {
    search?: string;
    categorySlug?: string;
    verificationStatus?: string;
  }
) {
  try {
    await ensureCategoriesSeeded();

    const conditions = [eq(documents.ownerUid, uid)];

    if (filters?.verificationStatus && filters.verificationStatus !== 'all') {
      conditions.push(eq(documents.verificationStatus, filters.verificationStatus));
    }

    if (filters?.search && filters.search.trim().length > 0) {
      const pattern = `%${filters.search.trim()}%`;
      const searchOr = or(
        ilike(documents.title, pattern),
        ilike(documents.originalFilename, pattern),
        ilike(documents.docSummary, pattern)
      );
      if (searchOr) conditions.push(searchOr);
    }

    if (filters?.categorySlug && filters.categorySlug !== 'all') {
      const cat = await db
        .select({ id: documentCategories.id })
        .from(documentCategories)
        .where(eq(documentCategories.slug, filters.categorySlug))
        .limit(1);
      if (cat.length > 0) {
        conditions.push(eq(documents.categoryId, cat[0].id));
      } else {
        return [];
      }
    }

    const rows = await db
      .select({
        id: documents.id,
        userId: documents.userId,
        ownerUid: documents.ownerUid,
        categoryId: documents.categoryId,
        title: documents.title,
        originalFilename: documents.originalFilename,
        mimeType: documents.mimeType,
        fileSizeBytes: documents.fileSizeBytes,
        checksumSha256: documents.checksumSha256,
        verificationStatus: documents.verificationStatus,
        docSummary: documents.docSummary,
        aiNotes: documents.aiNotes,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
        categorySlug: documentCategories.slug,
        categoryNameEn: documentCategories.nameEn,
        categoryNameTa: documentCategories.nameTa,
        processingStage: documentProcessingStatuses.stage,
        ocrProvider: documentProcessingStatuses.ocrProvider,
        extractedText: documentProcessingStatuses.extractedText,
        detectedCategorySlug: documentProcessingStatuses.detectedCategorySlug,
        confidenceScore: documentProcessingStatuses.confidenceScore,
        processedAt: documentProcessingStatuses.processedAt,
      })
      .from(documents)
      .leftJoin(documentCategories, eq(documents.categoryId, documentCategories.id))
      .leftJoin(
        documentProcessingStatuses,
        eq(documents.id, documentProcessingStatuses.documentId)
      )
      .where(and(...conditions))
      .orderBy(desc(documents.createdAt));

    return rows;
  } catch (error) {
    console.error('Database query failed in listUserDocuments:', error);
    throw new Error('Failed to fetch documents.', { cause: error });
  }
}

export async function getUserDocumentById(uid: string, documentId: number) {
  try {
    await ensureCategoriesSeeded();
    const rows = await db
      .select({
        id: documents.id,
        userId: documents.userId,
        ownerUid: documents.ownerUid,
        categoryId: documents.categoryId,
        title: documents.title,
        originalFilename: documents.originalFilename,
        mimeType: documents.mimeType,
        fileSizeBytes: documents.fileSizeBytes,
        storageKey: documents.storageKey,
        checksumSha256: documents.checksumSha256,
        verificationStatus: documents.verificationStatus,
        docSummary: documents.docSummary,
        aiNotes: documents.aiNotes,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
        categorySlug: documentCategories.slug,
        categoryNameEn: documentCategories.nameEn,
        categoryNameTa: documentCategories.nameTa,
        processingStage: documentProcessingStatuses.stage,
        ocrProvider: documentProcessingStatuses.ocrProvider,
        extractedText: documentProcessingStatuses.extractedText,
        detectedCategorySlug: documentProcessingStatuses.detectedCategorySlug,
        confidenceScore: documentProcessingStatuses.confidenceScore,
        processedAt: documentProcessingStatuses.processedAt,
      })
      .from(documents)
      .leftJoin(documentCategories, eq(documents.categoryId, documentCategories.id))
      .leftJoin(
        documentProcessingStatuses,
        eq(documents.id, documentProcessingStatuses.documentId)
      )
      .where(and(eq(documents.id, documentId), eq(documents.ownerUid, uid)))
      .limit(1);

    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in getUserDocumentById:', error);
    throw new Error('Failed to retrieve document details.', { cause: error });
  }
}

export async function createDocumentRecord(input: {
  userId: number;
  ownerUid: string;
  categorySlug: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  storageKey: string;
  checksumSha256: string;
  verificationStatus: string;
  docSummary: string | null;
  aiNotes: string | null;
  stage: string;
  ocrProvider: string;
  extractedText: string | null;
  detectedCategorySlug: string | null;
  confidenceScore: number | null;
}) {
  try {
    await ensureCategoriesSeeded();

    const catRows = await db
      .select({ id: documentCategories.id })
      .from(documentCategories)
      .where(eq(documentCategories.slug, input.categorySlug))
      .limit(1);

    const categoryId = catRows[0]?.id ?? null;

    const insertedDocs = await db
      .insert(documents)
      .values({
        userId: input.userId,
        ownerUid: input.ownerUid,
        categoryId,
        title: input.title,
        originalFilename: input.originalFilename,
        mimeType: input.mimeType,
        fileSizeBytes: input.fileSizeBytes,
        storageKey: input.storageKey,
        checksumSha256: input.checksumSha256,
        verificationStatus: input.verificationStatus,
        docSummary: input.docSummary,
        aiNotes: input.aiNotes,
      })
      .returning();

    const doc = insertedDocs[0];

    await db.insert(documentProcessingStatuses).values({
      documentId: doc.id,
      userId: input.userId,
      stage: input.stage,
      ocrProvider: input.ocrProvider,
      extractedText: input.extractedText,
      detectedCategorySlug: input.detectedCategorySlug,
      confidenceScore: input.confidenceScore,
      processedAt: new Date(),
    });

    return await getUserDocumentById(input.ownerUid, doc.id);
  } catch (error) {
    console.error('Database query failed in createDocumentRecord:', error);
    throw new Error('Failed to save document metadata.', { cause: error });
  }
}

export async function updateDocumentRecord(
  uid: string,
  documentId: number,
  updates: {
    title?: string;
    categorySlug?: string;
    verificationStatus?: 'pending' | 'verified' | 'needs_review';
  }
) {
  try {
    const updatePayload: Partial<typeof documents.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (updates.title !== undefined) {
      updatePayload.title = updates.title;
    }
    if (updates.verificationStatus !== undefined) {
      updatePayload.verificationStatus = updates.verificationStatus;
    }
    if (updates.categorySlug !== undefined) {
      const cat = await db
        .select({ id: documentCategories.id })
        .from(documentCategories)
        .where(eq(documentCategories.slug, updates.categorySlug))
        .limit(1);
      if (cat.length > 0) {
        updatePayload.categoryId = cat[0].id;
      }
    }

    const rows = await db
      .update(documents)
      .set(updatePayload)
      .where(and(eq(documents.id, documentId), eq(documents.ownerUid, uid)))
      .returning();

    if (rows.length === 0) return null;
    return await getUserDocumentById(uid, documentId);
  } catch (error) {
    console.error('Database query failed in updateDocumentRecord:', error);
    throw new Error('Failed to update document metadata.', { cause: error });
  }
}

export async function deleteDocumentRecord(uid: string, documentId: number) {
  try {
    const deleted = await db
      .delete(documents)
      .where(and(eq(documents.id, documentId), eq(documents.ownerUid, uid)))
      .returning({
        id: documents.id,
        storageKey: documents.storageKey,
      });

    return deleted[0] ?? null;
  } catch (error) {
    console.error('Database query failed in deleteDocumentRecord:', error);
    throw new Error('Failed to delete document record.', { cause: error });
  }
}

export async function deleteAllUserDocuments(uid: string) {
  try {
    const deleted = await db
      .delete(documents)
      .where(eq(documents.ownerUid, uid))
      .returning({
        id: documents.id,
        storageKey: documents.storageKey,
      });
    return deleted;
  } catch (error) {
    console.error('Database query failed in deleteAllUserDocuments:', error);
    throw new Error('Failed to clear user documents.', { cause: error });
  }
}
