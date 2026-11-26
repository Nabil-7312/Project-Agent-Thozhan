import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  certificateRequirements,
  certificateServices,
  type CertificateFormFieldDef,
} from '../../db/schema.ts';
import { getIntegrationCapabilities } from './integrations.ts';

interface CertificateSeedItem {
  slug: string;
  nameEn: string;
  nameTa: string;
  department: string;
  description: string;
  eligibilityNotes: string;
  portalUrl: string;
  requirementSource: string;
  lastVerifiedDate: string;
  version: string;
  requiredCategorySlugs: string[];
  optionalCategorySlugs: string[];
  verificationNotes: string;
  formFields: CertificateFormFieldDef[];
}

export const STARTER_CERTIFICATES: CertificateSeedItem[] = [
  {
    slug: 'community-certificate',
    nameEn: 'Community Certificate',
    nameTa: 'சமூக சான்றிதழ்',
    department: 'Revenue Department, Government of Tamil Nadu',
    description:
      'Official certificate confirming applicant community classification (BC / MBC / DNC / SC / ST) for education, scholarships, and state welfare schemes.',
    eligibilityNotes:
      'Residents of Tamil Nadu applying with valid identity, residence proof, and supporting family community records. Specific sub-caste eligibility rules must be confirmed against current Revenue Department guidelines.',
    portalUrl: 'https://www.tnesevai.tn.gov.in/Citizen/',
    requirementSource: 'Tamil Nadu e-Sevai Citizen Services Directory (Verified Starter Set)',
    lastVerifiedDate: '2026-11-26',
    version: 'v1.0',
    requiredCategorySlugs: ['identity', 'residence-nativity', 'community-caste'],
    optionalCategorySlugs: ['education', 'welfare-pension'],
    verificationNotes:
      'Baseline documents: Photo/Identity Proof, Address/Residence Proof, and Supporting Community/Parent Certificate. Depending on applicant situation, Transfer Certificate or Family Card may also be requested during e-Sevai scrutiny (needs confirmation on portal).',
    formFields: [
      {
        fieldKey: 'applicantName',
        labelEn: 'Applicant Full Name',
        labelTa: 'விண்ணப்பதாரர் முழுப் பெயர்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['identity', 'community-caste', 'education'],
        helpText: 'Must match your identity and school/community records.',
      },
      {
        fieldKey: 'dateOfBirth',
        labelEn: 'Date of Birth',
        labelTa: 'பிறந்த தேதி',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['identity', 'education'],
        helpText: 'Format DD/MM/YYYY as shown on your birth or school record.',
      },
      {
        fieldKey: 'parentOrGuardianName',
        labelEn: 'Father / Mother / Guardian Name',
        labelTa: 'தந்தை / தாய் / பாதுகாவலர் பெயர்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['community-caste', 'identity', 'education'],
        helpText: 'Used to link supporting parent community records.',
      },
      {
        fieldKey: 'communityClaimed',
        labelEn: 'Community & Sub-Caste Category',
        labelTa: 'சமூகம் & உட்பிரிவு',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['community-caste', 'education'],
        helpText: 'Confirm exact community name as listed in supporting family certificate.',
        needsConfirmationNote: 'Verify exact sub-caste spelling on the Tamil Nadu e-Sevai form.',
      },
      {
        fieldKey: 'residentialAddress',
        labelEn: 'Current Residential Address',
        labelTa: 'தற்போதைய முகவரி',
        required: true,
        inputType: 'textarea',
        sourceCategorySlugs: ['residence-nativity', 'identity', 'welfare-pension'],
        helpText: 'Include door number, street, and locality.',
      },
      {
        fieldKey: 'district',
        labelEn: 'District',
        labelTa: 'மாவட்டம்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['residence-nativity', 'community-caste'],
        helpText: 'Tamil Nadu revenue district.',
      },
      {
        fieldKey: 'talukOrVillage',
        labelEn: 'Taluk / Town / Village',
        labelTa: 'வட்டம் / நகரம் / கிராமம்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['residence-nativity', 'community-caste'],
        helpText: 'Confirm your revenue taluk and village/ward.',
        needsConfirmationNote: 'Required by Revenue e-Sevai routing; confirm manually if missing from documents.',
      },
    ],
  },
  {
    slug: 'nativity-certificate',
    nameEn: 'Nativity Certificate',
    nameTa: 'பூர்வீக சான்றிதழ்',
    department: 'Revenue Department, Government of Tamil Nadu',
    description:
      'Certifies continuous residence or birth nativity in Tamil Nadu for higher education admissions and state domiciliary benefits.',
    eligibilityNotes:
      'Typically requires proof of continuous residence in Tamil Nadu (e.g., 5+ years or birth nativity). Exact duration criteria vary by scheme and must be confirmed.',
    portalUrl: 'https://www.tnesevai.tn.gov.in/Citizen/',
    requirementSource: 'Tamil Nadu e-Sevai Citizen Services Directory (Verified Starter Set)',
    lastVerifiedDate: '2026-11-26',
    version: 'v1.0',
    requiredCategorySlugs: ['identity', 'residence-nativity'],
    optionalCategorySlugs: ['education', 'land-property', 'welfare-pension'],
    verificationNotes:
      'Baseline documents: Identity Proof and Residence/Nativity Proof (such as utility bill, family card, or birth/school records showing Tamil Nadu residence). Supporting school or property records may be needed depending on applicant age.',
    formFields: [
      {
        fieldKey: 'applicantName',
        labelEn: 'Applicant Full Name',
        labelTa: 'விண்ணப்பதாரர் முழுப் பெயர்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['identity', 'residence-nativity'],
        helpText: 'Full legal name as printed on identity proof.',
      },
      {
        fieldKey: 'dateOfBirth',
        labelEn: 'Date of Birth',
        labelTa: 'பிறந்த தேதி',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['identity', 'education'],
        helpText: 'Format DD/MM/YYYY.',
      },
      {
        fieldKey: 'parentOrGuardianName',
        labelEn: 'Father / Mother / Guardian Name',
        labelTa: 'தந்தை / தாய் / பாதுகாவலர் பெயர்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['residence-nativity', 'identity'],
        helpText: 'Parent or guardian name.',
      },
      {
        fieldKey: 'birthPlace',
        labelEn: 'Place of Birth',
        labelTa: 'பிறந்த இடம்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['residence-nativity', 'education'],
        helpText: 'Town/village and district of birth.',
      },
      {
        fieldKey: 'yearsOfResidence',
        labelEn: 'Years of Continuous Residence in TN',
        labelTa: 'தமிழ்நாட்டில் வசிக்கும் ஆண்டுகள்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['residence-nativity'],
        helpText: 'Confirm number of years residing at the Tamil Nadu address.',
        needsConfirmationNote: 'Confirm duration carefully against supporting utility/school records.',
      },
      {
        fieldKey: 'residentialAddress',
        labelEn: 'Permanent & Current Address',
        labelTa: 'நிரந்தர மற்றும் தற்போதைய முகவரி',
        required: true,
        inputType: 'textarea',
        sourceCategorySlugs: ['residence-nativity', 'identity'],
        helpText: 'Complete address with PIN code.',
      },
      {
        fieldKey: 'district',
        labelEn: 'District',
        labelTa: 'மாவட்டம்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['residence-nativity'],
        helpText: 'Tamil Nadu district.',
      },
    ],
  },
  {
    slug: 'income-certificate',
    nameEn: 'Income Certificate',
    nameTa: 'வருமான சான்றிதழ்',
    department: 'Revenue Department, Government of Tamil Nadu',
    description:
      'Verifies annual household income for scholarships, fee concessions, legal aid, and state welfare eligibility.',
    eligibilityNotes:
      'Issued by the Tahsildar / Revenue authority based on family earnings proof (salary slips, self-declaration, or agricultural/business records).',
    portalUrl: 'https://www.tnesevai.tn.gov.in/Citizen/',
    requirementSource: 'Tamil Nadu e-Sevai Citizen Services Directory (Verified Starter Set)',
    lastVerifiedDate: '2026-11-26',
    version: 'v1.0',
    requiredCategorySlugs: ['identity', 'residence-nativity', 'income-revenue'],
    optionalCategorySlugs: ['welfare-pension', 'land-property'],
    verificationNotes:
      'Baseline documents: Identity Proof, Residence Proof, and Income Proof (Salary Slip / Form 16 / Self-Declaration). Smart Family Card or Land details may be required depending on household occupation (needs confirmation).',
    formFields: [
      {
        fieldKey: 'applicantName',
        labelEn: 'Applicant Full Name',
        labelTa: 'விண்ணப்பதாரர் முழுப் பெயர்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['identity', 'income-revenue'],
        helpText: 'Applicant full name.',
      },
      {
        fieldKey: 'parentOrGuardianName',
        labelEn: 'Father / Mother / Spouse Name',
        labelTa: 'தந்தை / தாய் / கணவர் அல்லது மனைவி பெயர்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['income-revenue', 'identity'],
        helpText: 'Head of family or earning member name.',
      },
      {
        fieldKey: 'occupation',
        labelEn: 'Family Occupation / Income Source',
        labelTa: 'தொழில் / வருமான ஆதாரம்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['income-revenue'],
        helpText: 'e.g., Salaried, Agriculture, Small Business, Daily Wage.',
      },
      {
        fieldKey: 'annualFamilyIncome',
        labelEn: 'Total Annual Family Income (INR)',
        labelTa: 'குடும்ப ஆண்டு வருமானம் (ரூ)',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['income-revenue'],
        helpText: 'Total annual household income in Rupees as stated on supporting proof.',
        needsConfirmationNote: 'Double-check total annual household income before submitting on e-Sevai.',
      },
      {
        fieldKey: 'residentialAddress',
        labelEn: 'Residential Address',
        labelTa: 'இருப்பிட முகவரி',
        required: true,
        inputType: 'textarea',
        sourceCategorySlugs: ['residence-nativity', 'identity'],
        helpText: 'Current residential address.',
      },
      {
        fieldKey: 'district',
        labelEn: 'District',
        labelTa: 'மாவட்டம்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['residence-nativity', 'income-revenue'],
        helpText: 'Tamil Nadu district.',
      },
      {
        fieldKey: 'purposeOfCertificate',
        labelEn: 'Purpose of Income Certificate',
        labelTa: 'சான்றிதழ் தேவைப்படும் காரணம்',
        required: true,
        inputType: 'text',
        sourceCategorySlugs: ['income-revenue'],
        helpText: 'e.g., Scholarship, Education Admission, Welfare Scheme.',
      },
    ],
  },
];

let seeded = false;

export async function ensureCertificatesSeeded(): Promise<void> {
  if (seeded) return;
  try {
    const capabilities = getIntegrationCapabilities();
    for (const item of STARTER_CERTIFICATES) {
      const existing = await db
        .select()
        .from(certificateServices)
        .where(eq(certificateServices.slug, item.slug))
        .limit(1);

      let certId: number;
      if (existing.length === 0) {
        const inserted = await db
          .insert(certificateServices)
          .values({
            slug: item.slug,
            nameEn: item.nameEn,
            nameTa: item.nameTa,
            department: item.department,
            description: item.description,
            eligibilityNotes: item.eligibilityNotes,
            portalUrl: item.portalUrl,
            requirementSource: item.requirementSource,
            lastVerifiedDate: item.lastVerifiedDate,
            integrationAvailability: capabilities.status,
            isActive: true,
          })
          .returning();
        certId = inserted[0].id;
      } else {
        certId = existing[0].id;
        if (existing[0].integrationAvailability !== capabilities.status) {
          await db
            .update(certificateServices)
            .set({
              integrationAvailability: capabilities.status,
              updatedAt: new Date(),
            })
            .where(eq(certificateServices.id, certId));
        }
      }

      const existingReqs = await db
        .select()
        .from(certificateRequirements)
        .where(eq(certificateRequirements.certificateId, certId))
        .limit(1);

      if (existingReqs.length === 0) {
        await db.insert(certificateRequirements).values({
          certificateId: certId,
          version: item.version,
          requiredCategorySlugsJson: item.requiredCategorySlugs,
          optionalCategorySlugsJson: item.optionalCategorySlugs,
          formFieldsSchemaJson: item.formFields,
          verificationNotes: item.verificationNotes,
        });
      }
    }
    seeded = true;
  } catch (error) {
    console.error('Failed to seed Phase 2 certificate services:', error);
    throw new Error('Failed to load certificate service catalog.', { cause: error });
  }
}

export async function listCertificateServices() {
  await ensureCertificatesSeeded();
  const capabilities = getIntegrationCapabilities();
  const services = await db
    .select()
    .from(certificateServices)
    .where(eq(certificateServices.isActive, true));

  return services.map((s) => ({
    ...s,
    integrationAvailability: capabilities.status,
  }));
}

export async function getCertificateWithRequirements(certificateId: number) {
  await ensureCertificatesSeeded();
  const capabilities = getIntegrationCapabilities();

  const certRows = await db
    .select()
    .from(certificateServices)
    .where(eq(certificateServices.id, certificateId))
    .limit(1);

  if (certRows.length === 0) return null;

  const reqRows = await db
    .select()
    .from(certificateRequirements)
    .where(eq(certificateRequirements.certificateId, certificateId))
    .limit(1);

  return {
    certificate: {
      ...certRows[0],
      integrationAvailability: capabilities.status,
    },
    requirements: reqRows[0] ?? null,
  };
}
