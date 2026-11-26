import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface GuidedStep {
  stepNumber: number;
  categorySlug: string;
  documentTitleEn: string;
  documentTitleTa: string;
  whyRequiredEn: string;
  whyRequiredTa: string;
  acceptedFormats: string;
}

export interface ESevaiRequiredDocGuide {
  labelEn: string;
  labelTa: string;
  categorySlug: string | null;
  mandatory: boolean;
}

export interface ESevaiServiceGuide {
  serviceCode: string;
  slug: string;
  nameEn: string;
  nameTa: string;
  department: string;
  officialPortalUrl: string;
  officialFee: string;
  canRequired: boolean;
  workflowSummary: string;
  eligibility: string[];
  guidelines: string[];
  requiredDocuments: ESevaiRequiredDocGuide[];
  phase2Supported: boolean;
}

export const TN_ESEVAI_PORTAL_URL = 'https://www.tnesevai.tn.gov.in/Citizen/';

export const TN_ESEVAI_SERVICES_GUIDE: ESevaiServiceGuide[] = [
  {
    serviceCode: 'REV-101',
    slug: 'community-certificate',
    nameEn: 'Community Certificate',
    nameTa: 'சமூக சான்றிதழ்',
    department: 'Revenue Department, Government of Tamil Nadu',
    officialPortalUrl: TN_ESEVAI_PORTAL_URL,
    officialFee: '₹60 government service charge',
    canRequired: true,
    workflowSummary: 'VAO → Revenue Inspector (RI) → Tahsildar digital approval',
    eligibility: [
      'Resident / native of Tamil Nadu.',
      'Belongs to BC, BCM, MBC / DNC, SC, SCA, or ST classification recognized in Tamil Nadu.',
    ],
    guidelines: [
      'Register on tnesevai.tn.gov.in with your mobile number and Aadhaar to create a Citizen Access Number (CAN) before applying.',
      'On the official TN e-Sevai portal, upload clear PDF/JPEG scans (typically under 190 KB per file on portal upload).',
      'Attach parent or sibling community proof; if unavailable, school TC / SSLC marksheet mentioning community and local VAO inquiry apply.',
      'Complete OTP verification, ₹60 online fee payment, and final declaration yourself on the official portal.',
    ],
    requiredDocuments: [
      {
        labelEn: 'Passport-size Photograph of applicant',
        labelTa: 'பாஸ்போர்ட் அளவு புகைப்படம்',
        categorySlug: 'identity',
        mandatory: true,
      },
      {
        labelEn: 'Identity & Address Proof (Aadhaar / Voter ID / Smart Ration Card)',
        labelTa: 'அடையாளம் & முகவரி சான்று (ஆதார் / குடும்ப அட்டை)',
        categorySlug: 'identity',
        mandatory: true,
      },
      {
        labelEn: 'Residence Proof (Smart Ration Card / Utility Bill)',
        labelTa: 'இருப்பிடச் சான்று (குடும்ப அட்டை / மின் கட்டண ரசீது)',
        categorySlug: 'residence-nativity',
        mandatory: true,
      },
      {
        labelEn: "Father's, Mother's, or Sibling's Community Certificate",
        labelTa: 'தந்தை / தாய் / உடன்பிறந்தோர் சமூக சான்றிதழ்',
        categorySlug: 'community-caste',
        mandatory: true,
      },
      {
        labelEn: 'School Transfer Certificate (TC) / SSLC Marksheet (if applicable)',
        labelTa: 'பள்ளி மாற்றுச் சான்றிதழ் (TC) / மதிப்பெண் பட்டியல்',
        categorySlug: 'education',
        mandatory: false,
      },
      {
        labelEn: 'Signed Self-Declaration Form (filled on e-Sevai portal)',
        labelTa: 'கையொப்பமிட்ட சுய அறிவிப்பு படிவம்',
        categorySlug: null,
        mandatory: true,
      },
    ],
    phase2Supported: true,
  },
  {
    serviceCode: 'REV-102',
    slug: 'nativity-certificate',
    nameEn: 'Nativity Certificate',
    nameTa: 'பூர்வீக சான்றிதழ்',
    department: 'Revenue Department, Government of Tamil Nadu',
    officialPortalUrl: TN_ESEVAI_PORTAL_URL,
    officialFee: '₹60 government service charge',
    canRequired: true,
    workflowSummary: 'VAO → Revenue Inspector (RI) → Tahsildar digital approval',
    eligibility: [
      'Applicant must have permanent domicile roots in Tamil Nadu or continuous residence in Tamil Nadu for at least 5 years.',
      'Mandatory for TNEA / DME counselling if schooling (Classes 6–12 or 8–12) was partly completed outside Tamil Nadu.',
    ],
    guidelines: [
      'CAN (Citizen Access Number) registration on tnesevai.tn.gov.in is mandatory prior to submission.',
      'Submit continuous 5+ year residence proofs or parent nativity/property/school records in Tamil Nadu.',
      'Keep scanned files legible (PDF/JPEG within official e-Sevai portal file size limits, typically ~190 KB).',
      'Track VAO / RI / Tahsildar status using your application reference number on the TN e-Sevai portal.',
    ],
    requiredDocuments: [
      {
        labelEn: 'Passport-size Photograph of applicant',
        labelTa: 'பாஸ்போர்ட் அளவு புகைப்படம்',
        categorySlug: 'identity',
        mandatory: true,
      },
      {
        labelEn: 'Identity & Address Proof (Aadhaar / Voter ID / Smart Card)',
        labelTa: 'அடையாளம் & முகவரி சான்று',
        categorySlug: 'identity',
        mandatory: true,
      },
      {
        labelEn: 'Residence / Birth Proof (Smart Ration Card, Birth Certificate, or 5+ Year Stay Proof)',
        labelTa: 'இருப்பிட / பிறப்புச் சான்று (5 ஆண்டு வசிப்பிட ஆதாரம்)',
        categorySlug: 'residence-nativity',
        mandatory: true,
      },
      {
        labelEn: 'Educational Certificates (School TC / Study Certificates)',
        labelTa: 'பள்ளி மாற்றுச் சான்றிதழ் / படிப்புச் சான்று',
        categorySlug: 'education',
        mandatory: false,
      },
      {
        labelEn: "Parent's Nativity / School / Property Record (Patta / Deed)",
        labelTa: 'பெற்றோர் பூர்வீக / பட்டா / சொத்து ஆவணம்',
        categorySlug: 'land-property',
        mandatory: false,
      },
      {
        labelEn: 'Applicant Self-Declaration Form',
        labelTa: 'விண்ணப்பதாரர் சுய அறிவிப்பு படிவம்',
        categorySlug: null,
        mandatory: true,
      },
    ],
    phase2Supported: true,
  },
  {
    serviceCode: 'REV-103',
    slug: 'income-certificate',
    nameEn: 'Income Certificate',
    nameTa: 'வருமான சான்றிதழ்',
    department: 'Revenue Department, Government of Tamil Nadu',
    officialPortalUrl: TN_ESEVAI_PORTAL_URL,
    officialFee: '₹60 government service charge',
    canRequired: true,
    workflowSummary: 'VAO → Revenue Inspector (RI) → Tahsildar digital approval',
    eligibility: [
      'Families currently residing in Tamil Nadu seeking official verification of total annual household income.',
      'Used for educational scholarships, tuition fee concessions, legal aid, and state welfare schemes.',
    ],
    guidelines: [
      'Generate your Citizen Access Number (CAN) on tnesevai.tn.gov.in before starting the REV-103 application.',
      'Declare combined annual household income accurately from all earning family members (salary, business, agriculture, or daily wage).',
      'Upload latest salary slips / Form 16 for salaried members, or land Patta/Chitta and VAO income assessment for agriculture/self-employed households.',
      'Digitally signed certificate can be downloaded directly from the portal after Tahsildar approval.',
    ],
    requiredDocuments: [
      {
        labelEn: 'Passport-size Photograph of applicant',
        labelTa: 'பாஸ்போர்ட் அளவு புகைப்படம்',
        categorySlug: 'identity',
        mandatory: true,
      },
      {
        labelEn: 'Identity Proof (Aadhaar / PAN Card)',
        labelTa: 'அடையாளச் சான்று (ஆதார் / பான் அட்டை)',
        categorySlug: 'identity',
        mandatory: true,
      },
      {
        labelEn: 'Address / Family Proof (Smart Ration Card / Utility Bill)',
        labelTa: 'முகவரி / குடும்ப அட்டை (ரேஷன் கார்டு)',
        categorySlug: 'residence-nativity',
        mandatory: true,
      },
      {
        labelEn: 'Income Proof (Salary Slip, Form 16, ITR, or Occupation Income Statement)',
        labelTa: 'வருமான ஆதாரம் (சம்பளச் சீட்டு / படிவம் 16)',
        categorySlug: 'income-revenue',
        mandatory: true,
      },
      {
        labelEn: 'Land Records (Patta / Chitta) if earning from agriculture',
        labelTa: 'விவசாய வருமானம் எனில் பட்டா / சிட்டா ஆவணம்',
        categorySlug: 'land-property',
        mandatory: false,
      },
      {
        labelEn: 'Signed Income Self-Declaration Form',
        labelTa: 'வருமான சுய அறிவிப்பு படிவம்',
        categorySlug: null,
        mandatory: true,
      },
    ],
    phase2Supported: true,
  },
  {
    serviceCode: 'REV-104',
    slug: 'first-graduate-certificate',
    nameEn: 'First Graduate Certificate',
    nameTa: 'முதல் பட்டதாரி சான்றிதழ்',
    department: 'Revenue Department, Government of Tamil Nadu',
    officialPortalUrl: TN_ESEVAI_PORTAL_URL,
    officialFee: '₹60 government service charge',
    canRequired: true,
    workflowSummary: 'VAO → Revenue Inspector (RI) → Tahsildar digital approval',
    eligibility: [
      'Applicant whose parents, siblings, and grandparents have not completed any undergraduate degree.',
      'Used for professional course tuition fee waivers (such as TNEA engineering / medical counselling).',
    ],
    guidelines: [
      'Create a Citizen Access Number (CAN) on tnesevai.tn.gov.in and select Revenue Department → REV-104.',
      'Family composition is verified using the Smart Ration Card and parent/sibling school Transfer Certificates.',
      'Separate self-declarations signed by the applicant, father, and mother confirming no graduate in the family are required.',
      'Prepare this directly on the TN e-Sevai portal or authorized CSC after organizing your Education and Family documents in your Vault.',
    ],
    requiredDocuments: [
      {
        labelEn: 'Passport-size Photograph & Identity Proof (Aadhaar)',
        labelTa: 'புகைப்படம் & அடையாளச் சான்று',
        categorySlug: 'identity',
        mandatory: true,
      },
      {
        labelEn: 'Smart Family Card (Ration Card) showing all family members',
        labelTa: 'குடும்ப அட்டை (Smart Ration Card)',
        categorySlug: 'welfare-pension',
        mandatory: true,
      },
      {
        labelEn: "Applicant's & Parents' School Transfer Certificates (TC) / Study Certificates",
        labelTa: 'விண்ணப்பதாரர் மற்றும் பெற்றோரின் பள்ளி TC சான்றுகள்',
        categorySlug: 'education',
        mandatory: true,
      },
      {
        labelEn: 'Address Proof (Utility Bill / Residence Record)',
        labelTa: 'முகவரி சான்று',
        categorySlug: 'residence-nativity',
        mandatory: true,
      },
      {
        labelEn: 'Self-Declarations signed by Applicant, Father & Mother',
        labelTa: 'விண்ணப்பதாரர், தந்தை, தாய் சுய அறிவிப்பு படிவங்கள்',
        categorySlug: null,
        mandatory: true,
      },
    ],
    phase2Supported: false,
  },
  {
    serviceCode: 'REV-114',
    slug: 'legal-heir-certificate',
    nameEn: 'Legal Heir Certificate (Varisu)',
    nameTa: 'வாரிசு சான்றிதழ்',
    department: 'Revenue Department, Government of Tamil Nadu',
    officialPortalUrl: TN_ESEVAI_PORTAL_URL,
    officialFee: '₹60 government service charge',
    canRequired: true,
    workflowSummary: 'VAO field inquiry → Revenue Inspector → Tahsildar approval',
    eligibility: [
      'Immediate legal successors of a deceased Tamil Nadu resident (spouse, children, parents, or eligible dependents).',
      'Required for family pension, bank/insurance claims, service benefits, and property succession records.',
    ],
    guidelines: [
      'Register CAN on tnesevai.tn.gov.in using the primary applicant mobile number and Aadhaar.',
      'List all surviving and deceased legal heirs accurately without omission; VAO conducts local inquiry.',
      'Attach official Death Certificate plus identity and relationship proofs for every surviving legal heir.',
      'Submit directly on the official TN e-Sevai portal or via an authorized e-Sevai Centre.',
    ],
    requiredDocuments: [
      {
        labelEn: 'Official Death Certificate of the deceased',
        labelTa: 'இறப்புச் சான்றிதழ்',
        categorySlug: 'other',
        mandatory: true,
      },
      {
        labelEn: 'Identity & Address Proof of deceased and surviving legal heirs (Aadhaar / Voter ID)',
        labelTa: 'அனைத்து வாரிசுதாரர்களின் அடையாள சான்று',
        categorySlug: 'identity',
        mandatory: true,
      },
      {
        labelEn: 'Smart Family Card / Marriage / Birth Certificates proving relationship',
        labelTa: 'உறவுமுறை சான்று (குடும்ப அட்டை / திருமண / பிறப்பு சான்று)',
        categorySlug: 'welfare-pension',
        mandatory: true,
      },
      {
        labelEn: 'Residence Proof of the deceased in Tamil Nadu',
        labelTa: 'இறந்தவரின் இருப்பிட சான்று',
        categorySlug: 'residence-nativity',
        mandatory: true,
      },
      {
        labelEn: 'Self-Declaration Affidavit listing all legal heirs',
        labelTa: 'அனைத்து வாரிசுதாரர்களின் சுய அறிவிப்பு',
        categorySlug: null,
        mandatory: true,
      },
    ],
    phase2Supported: false,
  },
  {
    serviceCode: 'REV-116',
    slug: 'residence-certificate',
    nameEn: 'Residence Certificate',
    nameTa: 'இருப்பிடச் சான்றிதழ்',
    department: 'Revenue Department, Government of Tamil Nadu',
    officialPortalUrl: TN_ESEVAI_PORTAL_URL,
    officialFee: '₹60 government service charge',
    canRequired: true,
    workflowSummary: 'VAO → Revenue Inspector (RI) → Tahsildar digital approval',
    eligibility: [
      'Individuals currently residing at a verified local address within a Tamil Nadu taluk / district.',
      'Used to establish local address verification for state civic services, employment, or admissions.',
    ],
    guidelines: [
      'Generate your Citizen Access Number (CAN) on tnesevai.tn.gov.in before applying under REV-116.',
      'Ensure address details on Aadhaar, Smart Ration Card, Electricity Bill, or Rental Agreement match clearly.',
      'Keep scanned documents legible within official TN e-Sevai PDF/JPEG upload limits.',
    ],
    requiredDocuments: [
      {
        labelEn: 'Passport-size Photograph & Identity Proof (Aadhaar / Voter ID)',
        labelTa: 'புகைப்படம் & அடையாளச் சான்று',
        categorySlug: 'identity',
        mandatory: true,
      },
      {
        labelEn: 'Local Address Proof (Smart Ration Card, EB Bill, Rental Deed, or Property Tax)',
        labelTa: 'உள்ளூர் முகவரி சான்று (குடும்ப அட்டை / மின் கட்டண ரசீது)',
        categorySlug: 'residence-nativity',
        mandatory: true,
      },
      {
        labelEn: 'Self-Declaration of current residence',
        labelTa: 'தற்போதைய இருப்பிட சுய அறிவிப்பு',
        categorySlug: null,
        mandatory: true,
      },
    ],
    phase2Supported: false,
  },
];

export const GUIDED_CITIZEN_CHECKLIST: GuidedStep[] = [
  {
    stepNumber: 1,
    categorySlug: 'identity',
    documentTitleEn: 'Identity Proof (Synthetic Test ID / Voter ID / PAN)',
    documentTitleTa: 'அடையாள சான்று (மாதிரி அடையாள அட்டை / வாக்காளர் அட்டை)',
    whyRequiredEn:
      'Used to confirm your citizen profile name and photo identity across Tamil Nadu civic applications. For testing, please use a synthetic test document.',
    whyRequiredTa:
      'உங்கள் பெயர் மற்றும் அடையாளத்தை உறுதிப்படுத்த இது பயன்படுகிறது. சோதனைக்கு மாதிரி ஆவணத்தை மட்டும் பதிவேற்றவும்.',
    acceptedFormats: 'PDF, JPG, JPEG, or PNG (up to 10 MB)',
  },
  {
    stepNumber: 2,
    categorySlug: 'residence-nativity',
    documentTitleEn: 'Residence or Nativity Certificate',
    documentTitleTa: 'இருப்பிட அல்லது பூர்வீக சான்றிதழ்',
    whyRequiredEn:
      'Confirms your Tamil Nadu district and residential address for state scholarships, certificates, and local services.',
    whyRequiredTa:
      'தமிழ்நாட்டில் உங்கள் மாவட்டம் மற்றும் முகவரியை உறுதிப்படுத்த இது தேவைப்படுகிறது.',
    acceptedFormats: 'PDF, JPG, JPEG, or PNG (up to 10 MB)',
  },
  {
    stepNumber: 3,
    categorySlug: 'income-revenue',
    documentTitleEn: 'Income Certificate',
    documentTitleTa: 'வருமான சான்றிதழ்',
    whyRequiredEn:
      'Issued by the Revenue Department to verify annual family income for welfare, tuition fee waiver, and scholarship schemes.',
    whyRequiredTa:
      'கல்வி உதவித்தொகை மற்றும் நலத்திட்டங்களுக்கு குடும்ப ஆண்டு வருமானத்தை உறுதிப்படுத்த இது உதவும்.',
    acceptedFormats: 'PDF, JPG, JPEG, or PNG (up to 10 MB)',
  },
  {
    stepNumber: 4,
    categorySlug: 'community-caste',
    documentTitleEn: 'Community Certificate',
    documentTitleTa: 'சமூக சான்றிதழ்',
    whyRequiredEn:
      'Required for reservation benefits, educational admissions, and state government welfare eligibility.',
    whyRequiredTa:
      'கல்வி சேர்க்கை மற்றும் அரசு நலத்திட்ட தகுதியை உறுதிப்படுத்த சமூக சான்றிதழ் பயன்படுகிறது.',
    acceptedFormats: 'PDF, JPG, JPEG, or PNG (up to 10 MB)',
  },
  {
    stepNumber: 5,
    categorySlug: 'education',
    documentTitleEn: 'Education Marksheet or Transfer Certificate',
    documentTitleTa: 'கல்வி மதிப்பெண் பட்டியல் / மாற்று சான்றிதழ்',
    whyRequiredEn:
      'Keeps your academic records ready for college admissions, employment registration, or scholarship verification.',
    whyRequiredTa:
      'கல்லூரி சேர்க்கை மற்றும் வேலைவாய்ப்பு பதிவுக்காக கல்வி சான்றிதழ்களை பாதுகாப்பாக சேமிக்கலாம்.',
    acceptedFormats: 'PDF, JPG, JPEG, or PNG (up to 10 MB)',
  },
];

export interface AgentGuidanceResponse {
  replyEn: string;
  replyTa: string;
  nextStep: GuidedStep | null;
  completedCount: number;
  totalSteps: number;
  matchedService?: ESevaiServiceGuide | null;
  services?: ESevaiServiceGuide[];
}

function findMatchingESevaiService(message: string): ESevaiServiceGuide | null {
  const q = message.toLowerCase();
  if (/rev-?101|community|caste|சமூக|சாதி/i.test(q)) {
    return TN_ESEVAI_SERVICES_GUIDE.find((s) => s.serviceCode === 'REV-101') ?? null;
  }
  if (/rev-?102|nativity|பூர்வீக/i.test(q)) {
    return TN_ESEVAI_SERVICES_GUIDE.find((s) => s.serviceCode === 'REV-102') ?? null;
  }
  if (/rev-?103|income|வருமான/i.test(q)) {
    return TN_ESEVAI_SERVICES_GUIDE.find((s) => s.serviceCode === 'REV-103') ?? null;
  }
  if (/rev-?104|first\s*graduate|பட்டதாரி/i.test(q)) {
    return TN_ESEVAI_SERVICES_GUIDE.find((s) => s.serviceCode === 'REV-104') ?? null;
  }
  if (/rev-?114|legal\s*heir|varisu|வாரிசு/i.test(q)) {
    return TN_ESEVAI_SERVICES_GUIDE.find((s) => s.serviceCode === 'REV-114') ?? null;
  }
  if (/rev-?116|residence|இருப்பிட/i.test(q)) {
    return TN_ESEVAI_SERVICES_GUIDE.find((s) => s.serviceCode === 'REV-116') ?? null;
  }
  return null;
}

function isGeneralPortalGuidelineQuery(message: string): boolean {
  const q = message.toLowerCase();
  return /e-?sevai|tnesevai|guideline|can\b|citizen access|eligibility|fee|services|how to apply|வழிகாட்டுதல்|தகுதி/i.test(
    q
  );
}

function buildServiceReply(
  service: ESevaiServiceGuide,
  uniqueUploaded: Set<string>
): { replyEn: string; replyTa: string } {
  const vaultTracked = service.requiredDocuments.filter((d) => d.categorySlug);
  const readyCount = vaultTracked.filter(
    (d) => d.categorySlug && uniqueUploaded.has(d.categorySlug)
  ).length;

  const replyEn =
    `${service.serviceCode} · ${service.nameEn} (${service.officialFee}, CAN registration required on tnesevai.tn.gov.in). ` +
    `Eligibility: ${service.eligibility.join(' ')} ` +
    `From your Document Wallet, ${readyCount} of ${vaultTracked.length} trackable supporting document categories are already stored. See the full Eligibility, Guidelines, and Required Documents checklist below.`;

  const replyTa =
    `${service.serviceCode} · ${service.nameTa}: tnesevai.tn.gov.in இணையதளத்தில் CAN எண் பதிவு மற்றும் ${service.officialFee} கட்டணத்துடன் விண்ணப்பிக்கலாம். தேவையான ஆவணங்கள் மற்றும் தகுதி விவரங்கள் கீழே கொடுக்கப்பட்டுள்ளன.`;

  return { replyEn, replyTa };
}

export async function generateAgentGuidance(params: {
  userMessage: string;
  uploadedCategorySlugs: string[];
  preferredLanguage: string;
  lastUploadedTitle?: string;
  citizenName?: string;
}): Promise<AgentGuidanceResponse> {
  const {
    userMessage,
    uploadedCategorySlugs,
    preferredLanguage,
    lastUploadedTitle,
    citizenName,
  } = params;

  const uniqueUploaded = new Set(uploadedCategorySlugs);
  const completedCount = GUIDED_CITIZEN_CHECKLIST.filter((step) =>
    uniqueUploaded.has(step.categorySlug)
  ).length;
  const nextStep =
    GUIDED_CITIZEN_CHECKLIST.find((step) => !uniqueUploaded.has(step.categorySlug)) ??
    null;

  const matchedService = findMatchingESevaiService(userMessage);
  if (matchedService && !lastUploadedTitle) {
    const { replyEn, replyTa } = buildServiceReply(matchedService, uniqueUploaded);
    return {
      replyEn,
      replyTa,
      nextStep,
      completedCount,
      totalSteps: GUIDED_CITIZEN_CHECKLIST.length,
      matchedService,
      services: TN_ESEVAI_SERVICES_GUIDE,
    };
  }

  if (!matchedService && !lastUploadedTitle && isGeneralPortalGuidelineQuery(userMessage)) {
    return {
      replyEn:
        'TN e-Sevai (tnesevai.tn.gov.in) General Guidelines: 1) Register with your mobile number and Aadhaar to generate a Citizen Access Number (CAN). 2) Select Revenue Department and choose your service code (REV-101 Community, REV-102 Nativity, REV-103 Income, REV-104 First Graduate, REV-114 Legal Heir, REV-116 Residence). 3) Standard fee is ₹60 per certificate, routed through VAO → RI → Tahsildar. Select any TN e-Sevai service button above to view its exact eligibility, guidelines, and documents required.',
      replyTa:
        'TN e-Sevai பொது வழிகாட்டுதல்: முதலில் tnesevai.tn.gov.in தளத்தில் CAN எண் உருவாக்கவும். சான்றிதழ் கட்டணம் ₹60. மேலே உள்ள சேவைகளில் ஒன்றைத் தேர்ந்தெடுத்து தகுதி மற்றும் தேவையான ஆவணங்களைப் பார்க்கலாம்.',
      nextStep,
      completedCount,
      totalSteps: GUIDED_CITIZEN_CHECKLIST.length,
      matchedService: null,
      services: TN_ESEVAI_SERVICES_GUIDE,
    };
  }

  const fallbackReplyEn = lastUploadedTitle
    ? `Thank you${citizenName ? `, ${citizenName}` : ''}! "${lastUploadedTitle}" is now encrypted and stored in your private vault. ${
        nextStep
          ? `Next, please upload one document: ${nextStep.documentTitleEn}. ${nextStep.whyRequiredEn}`
          : 'All 5 core citizen documents are safely in your vault! You can upload additional records anytime.'
      }`
    : nextStep
    ? `Vanakkam${citizenName ? ` ${citizenName}` : ''}! Let us organize your documents one at a time. Please upload your ${nextStep.documentTitleEn}. ${nextStep.whyRequiredEn}`
    : `Your core citizen vault is complete (${completedCount}/${GUIDED_CITIZEN_CHECKLIST.length} categories). You can preview, verify, or add more documents anytime.`;

  const fallbackReplyTa = lastUploadedTitle
    ? `நன்றி! "${lastUploadedTitle}" உங்கள் தனிப்பட்ட ஆவணப் பெட்டகத்தில் பாதுகாப்பாக சேமிக்கப்பட்டது. ${
        nextStep
          ? `அடுத்ததாக, ${nextStep.documentTitleTa} பதிவேற்றவும்.`
          : 'அனைத்து முக்கிய ஆவணங்களும் பாதுகாப்பாக சேமிக்கப்பட்டுள்ளன!'
      }`
    : nextStep
    ? `வணக்கம்! ஒரு நேரத்தில் ஒரு ஆவணமாக பதிவேற்றலாம். இப்போது உங்கள் ${nextStep.documentTitleTa} பதிவேற்றவும்.`
    : 'உங்கள் முக்கிய ஆவணங்கள் அனைத்தும் பாதுகாப்பாக உள்ளன!';

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length < 10 || apiKey === 'MY_GEMINI_API_KEY') {
    return {
      replyEn: fallbackReplyEn,
      replyTa: fallbackReplyTa,
      nextStep,
      completedCount,
      totalSteps: GUIDED_CITIZEN_CHECKLIST.length,
      matchedService: null,
      services: TN_ESEVAI_SERVICES_GUIDE,
    };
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

    const serviceContext = TN_ESEVAI_SERVICES_GUIDE.map(
      (s) => `${s.serviceCode} ${s.nameEn}: Fee ${s.officialFee}, CAN required`
    ).join('; ');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents:
        `You are Agent Thozhan, a warm, simple, trustworthy Personal Document Assistant for Tamil Nadu citizens.\n` +
        `Citizen name: ${citizenName || 'Citizen'}\n` +
        `Preferred language setting: ${preferredLanguage}\n` +
        `User message: "${userMessage}"\n` +
        `Just uploaded document: ${lastUploadedTitle || 'None in this turn'}\n` +
        `Completed checklist count: ${completedCount} of ${GUIDED_CITIZEN_CHECKLIST.length}\n` +
        `Next recommended document to ask for (ask for ONE document only): ${
          nextStep ? `${nextStep.documentTitleEn} (${nextStep.whyRequiredEn})` : 'All core checklist documents completed'
        }\n` +
        `Verified TN e-Sevai catalog: ${serviceContext}\n\n` +
        `Respond in very simple, friendly English (` +
        `replyEn, max 3 sentences) and a natural Tamil-friendly translation (` +
        `replyTa, max 2 sentences). Never invent user documents, never promise OTP/CAPTCHA bypass or automatic portal submission.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            replyEn: { type: Type.STRING },
            replyTa: { type: Type.STRING },
          },
          required: ['replyEn', 'replyTa'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      replyEn?: string;
      replyTa?: string;
    };

    return {
      replyEn: parsed.replyEn?.trim() || fallbackReplyEn,
      replyTa: parsed.replyTa?.trim() || fallbackReplyTa,
      nextStep,
      completedCount,
      totalSteps: GUIDED_CITIZEN_CHECKLIST.length,
      matchedService: null,
      services: TN_ESEVAI_SERVICES_GUIDE,
    };
  } catch (error) {
    console.warn('Agent Thozhan guidance fell back to deterministic mode:', error);
    return {
      replyEn: fallbackReplyEn,
      replyTa: fallbackReplyTa,
      nextStep,
      completedCount,
      totalSteps: GUIDED_CITIZEN_CHECKLIST.length,
      matchedService: null,
      services: TN_ESEVAI_SERVICES_GUIDE,
    };
  }
}
