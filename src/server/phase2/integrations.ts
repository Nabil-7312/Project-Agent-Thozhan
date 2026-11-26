export type IntegrationAvailabilityStatus =
  | 'OFFICIAL_API_AVAILABLE'
  | 'AUTHORIZED_BROWSER_AUTOMATION_AVAILABLE'
  | 'ASSISTED_MODE_ONLY'
  | 'INTEGRATION_UNAVAILABLE'
  | 'TEMPORARILY_UNAVAILABLE';

export type IntegrationMode =
  | 'MODE_A_OFFICIAL_API'
  | 'MODE_B_AUTHORIZED_AUTOMATION'
  | 'MODE_C_ASSISTED';

export interface IntegrationCapabilities {
  status: IntegrationAvailabilityStatus;
  recommendedMode: IntegrationMode;
  officialApi: {
    available: boolean;
    reason: string;
  };
  authorizedAutomation: {
    available: boolean;
    reason: string;
    restrictedActions: string[];
  };
  assistedMode: {
    available: boolean;
    reason: string;
  };
}

const RESTRICTED_PORTAL_ACTIONS = [
  'OTP verification',
  'CAPTCHA solving',
  'Citizen portal login credentials',
  'Fee payment',
  'Legal declarations',
  'Final application submission',
];

export function getIntegrationCapabilities(): IntegrationCapabilities {
  const apiEnabled = process.env.ESEVAI_OFFICIAL_API_ENABLED === 'true';
  const apiUrl = (process.env.ESEVAI_OFFICIAL_API_URL || '').trim();
  const officialApiAvailable = apiEnabled && apiUrl.startsWith('https://');

  const automationAuthorized = process.env.ESEVAI_AUTOMATION_AUTHORIZED === 'true';
  const allowlist = (process.env.ESEVAI_PORTAL_ALLOWLIST || '').trim();
  const browserAutomationAvailable =
    automationAuthorized && allowlist.length > 0;

  let status: IntegrationAvailabilityStatus = 'ASSISTED_MODE_ONLY';
  let recommendedMode: IntegrationMode = 'MODE_C_ASSISTED';

  if (officialApiAvailable) {
    status = 'OFFICIAL_API_AVAILABLE';
    recommendedMode = 'MODE_A_OFFICIAL_API';
  } else if (browserAutomationAvailable) {
    status = 'AUTHORIZED_BROWSER_AUTOMATION_AVAILABLE';
    recommendedMode = 'MODE_B_AUTHORIZED_AUTOMATION';
  }

  return {
    status,
    recommendedMode,
    officialApi: {
      available: officialApiAvailable,
      reason: officialApiAvailable
        ? 'Official API endpoint configured.'
        : 'External official e-Sevai developer API credentials are not configured or authorized.',
    },
    authorizedAutomation: {
      available: browserAutomationAvailable,
      reason: browserAutomationAvailable
        ? 'Authorized browser automation is enabled for allowlisted portal paths.'
        : 'Browser automation is disabled because portal owner authorization has not been configured.',
      restrictedActions: RESTRICTED_PORTAL_ACTIONS,
    },
    assistedMode: {
      available: true,
      reason:
        'Assisted Application Preparation is active: confirmed values are organized for manual entry with copy tools and progress saving.',
    },
  };
}

export interface PreparationExecutionResult {
  executedMode: IntegrationMode;
  integrationStatus: IntegrationAvailabilityStatus;
  nextAppStatus: 'AWAITING_USER_ACTION' | 'FAILED';
  message: string;
  fallbackUsed: boolean;
  preparedFormPayload: Array<{
    fieldKey: string;
    fieldLabel: string;
    confirmedValue: string;
    sourceDocumentTitle: string | null;
    portalFieldCompleted: boolean;
  }>;
  humanHandoverChecklist: string[];
}

/**
 * Mode A — Official API Adapter (only runs when explicitly configured & authorized)
 */
async function tryOfficialApiPreparation(
  _certificateSlug: string,
  _fields: Array<{ fieldKey: string; confirmedValue: string }>
): Promise<{ ok: boolean; error?: string }> {
  const capabilities = getIntegrationCapabilities();
  if (!capabilities.officialApi.available) {
    return {
      ok: false,
      error: capabilities.officialApi.reason,
    };
  }
  // No undocumented or invented official e-Sevai API endpoints are called.
  return {
    ok: false,
    error:
      'Official e-Sevai API adapter requires verified government partner endpoint specification before live dispatch.',
  };
}

/**
 * Mode B — Isolated Authorized Browser Automation Adapter (Playwright-ready boundary)
 * Strictly disabled unless ESEVAI_AUTOMATION_AUTHORIZED=true and ESEVAI_PORTAL_ALLOWLIST are set.
 */
async function tryAuthorizedBrowserAutomation(
  portalUrl: string,
  _fields: Array<{ fieldKey: string; confirmedValue: string }>
): Promise<{ ok: boolean; error?: string }> {
  const capabilities = getIntegrationCapabilities();
  if (!capabilities.authorizedAutomation.available) {
    return {
      ok: false,
      error: capabilities.authorizedAutomation.reason,
    };
  }

  const allowlist = (process.env.ESEVAI_PORTAL_ALLOWLIST || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  let parsedHost = '';
  try {
    parsedHost = new URL(portalUrl).hostname;
  } catch {
    return { ok: false, error: 'Invalid portal URL.' };
  }

  if (!allowlist.includes(parsedHost)) {
    return {
      ok: false,
      error: `Portal host "${parsedHost}" is not in ESEVAI_PORTAL_ALLOWLIST. Automation stopped safely.`,
    };
  }

  return {
    ok: false,
    error:
      'Authorized Playwright runtime is not attached in this container; switching safely to Assisted Application Preparation.',
  };
}

/**
 * Orchestrates Mode A / Mode B / Mode C with safe fallback to Mode C (Assisted Mode).
 */
export async function executeIntegrationPreparation(params: {
  requestedMode: IntegrationMode;
  certificateSlug: string;
  portalUrl: string;
  confirmedFields: Array<{
    fieldKey: string;
    fieldLabel: string;
    confirmedValue: string;
    sourceDocumentTitle: string | null;
    portalFieldCompleted: boolean;
  }>;
}): Promise<PreparationExecutionResult> {
  const { requestedMode, certificateSlug, portalUrl, confirmedFields } = params;
  const capabilities = getIntegrationCapabilities();

  const handover = [
    'Open the official Tamil Nadu e-Sevai Citizen Portal and sign in personally.',
    'Complete any OTP or CAPTCHA verification yourself.',
    'Enter or verify each prepared field using the copy actions below.',
    'Upload supporting documents directly on the official portal as instructed.',
    'Review the declaration, pay applicable government fees, and click Submit yourself.',
  ];

  if (requestedMode === 'MODE_A_OFFICIAL_API') {
    const apiRes = await tryOfficialApiPreparation(
      certificateSlug,
      confirmedFields.map((f) => ({
        fieldKey: f.fieldKey,
        confirmedValue: f.confirmedValue,
      }))
    );
    if (!apiRes.ok) {
      return {
        executedMode: 'MODE_C_ASSISTED',
        integrationStatus: capabilities.status,
        nextAppStatus: 'AWAITING_USER_ACTION',
        fallbackUsed: true,
        message: `${apiRes.error} Switched safely to Assisted Application Preparation while preserving all confirmed values.`,
        preparedFormPayload: confirmedFields,
        humanHandoverChecklist: handover,
      };
    }
  }

  if (requestedMode === 'MODE_B_AUTHORIZED_AUTOMATION') {
    const autoRes = await tryAuthorizedBrowserAutomation(
      portalUrl,
      confirmedFields.map((f) => ({
        fieldKey: f.fieldKey,
        confirmedValue: f.confirmedValue,
      }))
    );
    if (!autoRes.ok) {
      return {
        executedMode: 'MODE_C_ASSISTED',
        integrationStatus: capabilities.status,
        nextAppStatus: 'AWAITING_USER_ACTION',
        fallbackUsed: true,
        message: `${autoRes.error} Preserved all confirmed fields in Assisted Application Preparation mode.`,
        preparedFormPayload: confirmedFields,
        humanHandoverChecklist: handover,
      };
    }
  }

  return {
    executedMode: 'MODE_C_ASSISTED',
    integrationStatus: capabilities.status,
    nextAppStatus: 'AWAITING_USER_ACTION',
    fallbackUsed: false,
    message:
      'Application fields are prepared and verified. Follow the Assisted Preparation checklist to complete your official e-Sevai submission.',
    preparedFormPayload: confirmedFields,
    humanHandoverChecklist: handover,
  };
}
