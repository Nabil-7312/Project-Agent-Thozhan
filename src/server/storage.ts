import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png']);

function getVaultRoot(): string {
  const configured = process.env.VAULT_STORAGE_DIR;
  return path.resolve(configured && configured.trim() ? configured.trim() : './vault_storage');
}

function sanitizeUidSegment(uid: string): string {
  const cleaned = uid.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new Error('Invalid owner identifier for storage confinement.');
  }
  return cleaned;
}

function confineVaultPath(relativeKey: string): string {
  const root = getVaultRoot();
  const normalizedKey = relativeKey.replace(/^\/+/, '');
  const resolved = path.resolve(root, normalizedKey);
  if (!resolved.startsWith(root + path.sep)) {
    throw new Error('Access denied: storage path escaped private vault boundary.');
  }
  return resolved;
}

export interface ValidatedFile {
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png';
  extension: '.pdf' | '.jpg' | '.png';
  sizeBytes: number;
}

export function validateUploadedFile(
  buffer: Buffer,
  declaredMime: string,
  originalFilename: string
): ValidatedFile {
  if (!buffer || buffer.length === 0) {
    throw new Error('Uploaded file is empty.');
  }

  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new Error('File exceeds the 10 MB maximum limit.');
  }

  const ext = path.extname(originalFilename || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error('Unsupported file extension. Only PDF, JPG, JPEG, and PNG are allowed.');
  }

  const normalizedMime =
    declaredMime === 'image/jpg' || declaredMime === 'image/pjpeg'
      ? 'image/jpeg'
      : declaredMime === 'image/x-png'
      ? 'image/png'
      : declaredMime;

  const isGenericMime =
    !normalizedMime ||
    normalizedMime === 'application/octet-stream' ||
    normalizedMime === 'binary/octet-stream';

  if (!isGenericMime && !ALLOWED_MIME_TYPES.has(normalizedMime)) {
    throw new Error('Unsupported file type. Only PDF, JPG, JPEG, and PNG are allowed.');
  }

  // Magic-byte signature check to block spoofed extensions
  const isPdf =
    buffer.length >= 4 &&
    buffer.subarray(0, Math.min(buffer.length, 1024)).includes(Buffer.from('%PDF'));

  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;

  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;

  const expectedFromExt: 'application/pdf' | 'image/jpeg' | 'image/png' =
    ext === '.pdf'
      ? 'application/pdf'
      : ext === '.png'
      ? 'image/png'
      : 'image/jpeg';

  const canonicalMime = isGenericMime ? expectedFromExt : normalizedMime;

  if (canonicalMime === 'application/pdf' && (!isPdf || ext !== '.pdf')) {
    throw new Error('File content does not match a valid PDF header.');
  }
  if (
    canonicalMime === 'image/jpeg' &&
    (!isJpeg || (ext !== '.jpg' && ext !== '.jpeg'))
  ) {
    throw new Error('File content does not match a valid JPEG image.');
  }
  if (canonicalMime === 'image/png' && (!isPng || ext !== '.png')) {
    throw new Error('File content does not match a valid PNG image.');
  }

  const canonicalExt: '.pdf' | '.jpg' | '.png' =
    canonicalMime === 'application/pdf'
      ? '.pdf'
      : canonicalMime === 'image/png'
      ? '.png'
      : '.jpg';

  return {
    mimeType: canonicalMime as 'application/pdf' | 'image/jpeg' | 'image/png',
    extension: canonicalExt,
    sizeBytes: buffer.length,
  };
}

export async function savePrivateFile(
  ownerUid: string,
  buffer: Buffer,
  extension: '.pdf' | '.jpg' | '.png'
): Promise<{ storageKey: string; checksumSha256: string }> {
  const safeUid = sanitizeUidSegment(ownerUid);
  const fileId = crypto.randomUUID();
  const storageKey = `${safeUid}/${fileId}${extension}`;
  const targetPath = confineVaultPath(storageKey);

  await fs.mkdir(path.dirname(targetPath), { recursive: true, mode: 0o700 });
  await fs.writeFile(targetPath, buffer, { mode: 0o600 });

  const checksumSha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  return { storageKey, checksumSha256 };
}

export async function readPrivateFile(storageKey: string): Promise<Buffer> {
  const targetPath = confineVaultPath(storageKey);
  return await fs.readFile(targetPath);
}

export async function deletePrivateFile(storageKey: string): Promise<void> {
  const targetPath = confineVaultPath(storageKey);
  try {
    await fs.unlink(targetPath);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== 'ENOENT') {
      throw err;
    }
  }
}
