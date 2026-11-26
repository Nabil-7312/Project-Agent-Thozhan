import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { applicationDocuments } from '../../db/schema.ts';
import { getAllCategories, listUserDocuments } from '../../db/repository.ts';

export interface CategoryRequirementMatch {
  categorySlug: string;
  categoryNameEn: string;
  categoryNameTa: string;
  isRequired: boolean;
  status: 'available' | 'pending_verification' | 'needs_review' | 'missing';
  matchedDocuments: Array<{
    id: number;
    title: string;
    originalFilename: string;
    verificationStatus: string;
    processingStage: string | null;
    createdAt: Date;
  }>;
}

export interface DocumentMatchingSummary {
  requirementMatches: CategoryRequirementMatch[];
  matchedDocRecords: Array<{
    documentId: number;
    requiredCategorySlug: string;
    matchStatus: string;
    title: string;
  }>;
  missingRequiredCategories: string[];
  pendingReviewCategories: string[];
  allRequiredPresent: boolean;
}

export async function matchDocumentsForApplication(params: {
  uid: string;
  userId: number;
  applicationId: number;
  requiredCategorySlugs: string[];
  optionalCategorySlugs: string[];
}): Promise<DocumentMatchingSummary> {
  const { uid, userId, applicationId, requiredCategorySlugs, optionalCategorySlugs } =
    params;

  // Retrieve ONLY authenticated user's Phase 1 documents
  const [userDocs, categories] = await Promise.all([
    listUserDocuments(uid),
    getAllCategories(),
  ]);

  const catMap = new Map(categories.map((c) => [c.slug, c]));
  const allTargets: Array<{ slug: string; isRequired: boolean }> = [
    ...requiredCategorySlugs.map((slug) => ({ slug, isRequired: true })),
    ...optionalCategorySlugs
      .filter((slug) => !requiredCategorySlugs.includes(slug))
      .map((slug) => ({ slug, isRequired: false })),
  ];

  const requirementMatches: CategoryRequirementMatch[] = [];
  const matchedDocRecords: Array<{
    documentId: number;
    requiredCategorySlug: string;
    matchStatus: string;
    title: string;
  }> = [];
  const missingRequiredCategories: string[] = [];
  const pendingReviewCategories: string[] = [];

  for (const target of allTargets) {
    const catInfo = catMap.get(target.slug);
    const matchingDocs = userDocs.filter((d) => d.categorySlug === target.slug);

    let status: CategoryRequirementMatch['status'] = 'missing';
    if (matchingDocs.length > 0) {
      if (matchingDocs.some((d) => d.verificationStatus === 'verified')) {
        status = 'available';
      } else if (matchingDocs.some((d) => d.verificationStatus === 'needs_review')) {
        status = 'needs_review';
        if (target.isRequired) pendingReviewCategories.push(target.slug);
      } else {
        status = 'pending_verification';
        if (target.isRequired) pendingReviewCategories.push(target.slug);
      }

      for (const doc of matchingDocs) {
        matchedDocRecords.push({
          documentId: doc.id,
          requiredCategorySlug: target.slug,
          matchStatus:
            doc.verificationStatus === 'verified'
              ? 'available'
              : doc.verificationStatus === 'needs_review'
              ? 'needs_review'
              : 'pending_verification',
          title: doc.title,
        });
      }
    } else if (target.isRequired) {
      missingRequiredCategories.push(target.slug);
    }

    requirementMatches.push({
      categorySlug: target.slug,
      categoryNameEn: catInfo?.nameEn ?? target.slug,
      categoryNameTa: catInfo?.nameTa ?? '',
      isRequired: target.isRequired,
      status,
      matchedDocuments: matchingDocs.map((d) => ({
        id: d.id,
        title: d.title,
        originalFilename: d.originalFilename,
        verificationStatus: d.verificationStatus,
        processingStage: d.processingStage,
        createdAt: d.createdAt,
      })),
    });
  }

  // Replace stored matched-document links for this application session
  await db
    .delete(applicationDocuments)
    .where(eq(applicationDocuments.applicationId, applicationId));

  if (matchedDocRecords.length > 0) {
    const seenDocIds = new Set<number>();
    const toInsert = matchedDocRecords
      .filter((item) => {
        if (seenDocIds.has(item.documentId)) return false;
        seenDocIds.add(item.documentId);
        return true;
      })
      .map((item) => ({
        applicationId,
        documentId: item.documentId,
        userId,
        requiredCategorySlug: item.requiredCategorySlug,
        matchStatus: item.matchStatus,
        selectedForExtraction: true,
      }));

    if (toInsert.length > 0) {
      await db.insert(applicationDocuments).values(toInsert);
    }
  }

  return {
    requirementMatches,
    matchedDocRecords,
    missingRequiredCategories,
    pendingReviewCategories,
    allRequiredPresent: missingRequiredCategories.length === 0,
  };
}
