import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUserProfile } from '../db/repository.ts';

const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured = process.env.VAULT_SIGNING_SECRET;
  if (configured && configured.trim().length >= 16) {
    return configured.trim();
  }
  return EPHEMERAL_SIGNING_SECRET;
}

export interface UserProfileRecord {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string | null;
  district: string;
  preferredLanguage: string;
  onboardingCompleted: boolean;
  storageQuotaBytes: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  profile?: UserProfileRecord;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Authentication required. Please sign in to access your Document Vault.',
      code: 'AUTH_MISSING_TOKEN',
    });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({
      error: 'Authentication token is empty.',
      code: 'AUTH_EMPTY_TOKEN',
    });
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.uid) {
      return res.status(401).json({
        error: 'Invalid user identity token.',
        code: 'AUTH_INVALID_UID',
      });
    }

    const email = decoded.email ?? `${decoded.uid}@citizen.local`;
    const displayName =
      typeof decoded.name === 'string' ? decoded.name : undefined;

    const profile = await getOrCreateUserProfile(decoded.uid, email, displayName);

    req.user = decoded;
    req.profile = profile;
    return next();
  } catch (error) {
    console.error('Token verification failed:', error);
    return res.status(401).json({
      error: 'Your session is invalid or expired. Please sign in again.',
      code: 'AUTH_INVALID_TOKEN',
    });
  }
}

export interface SignedUrlPayload {
  docId: number;
  uid: string;
  exp: number;
}

export function createSignedDocumentToken(
  docId: number,
  uid: string,
  ttlSeconds = 120
): { token: string; expiresAt: string } {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload: SignedUrlPayload = { docId, uid, exp };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');

  return {
    token: `${encodedPayload}.${signature}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifySignedDocumentToken(
  token: string,
  expectedDocId: number
): SignedUrlPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const [encodedPayload, signature] = parts;
    const expectedSig = crypto
      .createHmac('sha256', getSigningSecret())
      .update(encodedPayload)
      .digest('base64url');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as SignedUrlPayload;

    if (
      typeof parsed.docId !== 'number' ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }

    if (parsed.docId !== expectedDocId) return null;
    if (Math.floor(Date.now() / 1000) > parsed.exp) return null;

    return parsed;
  } catch {
    return null;
  }
}
