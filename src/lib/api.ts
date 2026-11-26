export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  url: string,
  token: string | null,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(
      payload?.error || `Request failed with status ${res.status}`,
      res.status,
      payload?.code || 'HTTP_ERROR'
    );
  }

  return payload as T;
}

export function uploadDocumentWithProgress<T>(params: {
  file: File;
  title?: string;
  categorySlug?: string;
  token: string;
  onProgress: (percent: number) => void;
}): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/documents/upload', true);
    xhr.timeout = 45000;
    xhr.setRequestHeader('Authorization', `Bearer ${params.token}`);
    xhr.setRequestHeader('Accept', 'application/json');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const pct = Math.min(95, Math.round((event.loaded / event.total) * 95));
        params.onProgress(pct);
      }
    };

    xhr.onload = () => {
      params.onProgress(100);
      const rawText = (xhr.responseText || '').trim();
      let data: Record<string, unknown> | null = null;
      if (rawText) {
        try {
          data = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          data = null;
        }
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (data) {
          resolve(data as T);
          return;
        }
        reject(
          new ApiError(
            'Upload completed, but the server returned a non-JSON response. Please refresh your Document Wallet to check.',
            xhr.status,
            'NON_JSON_RESPONSE'
          )
        );
        return;
      }

      if (data && typeof data.error === 'string') {
        reject(
          new ApiError(
            data.error,
            xhr.status,
            typeof data.code === 'string' ? data.code : 'UPLOAD_ERROR'
          )
        );
        return;
      }

      if (xhr.status === 413) {
        reject(
          new ApiError(
            'File is too large for upload (413). Please try a smaller PDF, JPG, or PNG file.',
            413,
            'FILE_TOO_LARGE'
          )
        );
        return;
      }

      if (xhr.status === 502 || xhr.status === 503 || xhr.status === 504) {
        reject(
          new ApiError(
            `Vault server is temporarily busy or timed out (HTTP ${xhr.status}). Please try again.`,
            xhr.status,
            'GATEWAY_TIMEOUT'
          )
        );
        return;
      }

      const plainSnippet = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
      reject(
        new ApiError(
          plainSnippet
            ? `Upload failed (HTTP ${xhr.status}): ${plainSnippet}`
            : `Upload failed with HTTP status ${xhr.status || 'unknown'}.`,
          xhr.status,
          'UPLOAD_ERROR'
        )
      );
    };

    xhr.ontimeout = () => {
      reject(
        new ApiError(
          'Upload timed out after 45 seconds. Please check your connection and try again.',
          408,
          'UPLOAD_TIMEOUT'
        )
      );
    };

    xhr.onabort = () => {
      reject(new ApiError('Upload was cancelled.', 0, 'UPLOAD_ABORTED'));
    };

    xhr.onerror = () => {
      reject(
        new ApiError(
          'Network error while uploading document. Please try again.',
          0,
          'NETWORK_ERROR'
        )
      );
    };

    const formData = new FormData();
    formData.append('file', params.file);
    if (params.title && params.title.trim()) {
      formData.append('title', params.title.trim());
    }
    if (params.categorySlug) {
      formData.append('categorySlug', params.categorySlug);
    }

    xhr.send(formData);
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
