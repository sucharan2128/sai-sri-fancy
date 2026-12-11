let customerBearerToken: string | null = null;
let adminBearerToken: string | null = null;

export function setCustomerToken(token: string | null): void {
  customerBearerToken = token;
}

export function setAdminToken(token: string | null): void {
  adminBearerToken = token;
}

export function getCustomerToken(): string | null {
  return customerBearerToken;
}

export function getAdminToken(): string | null {
  return adminBearerToken;
}

interface RequestOptions extends RequestInit {
  scope?: 'public' | 'customer' | 'admin';
}

export async function apiRequest<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const { scope = 'public', headers = {}, ...rest } = options;
  const reqHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(headers as Record<string, string>),
  };

  if (scope === 'customer' && customerBearerToken) {
    reqHeaders.Authorization = `Bearer ${customerBearerToken}`;
  } else if (scope === 'admin' && adminBearerToken) {
    reqHeaders.Authorization = `Bearer ${adminBearerToken}`;
  }

  const response = await fetch(url, {
    ...rest,
    headers: reqHeaders,
    credentials: 'include',
  });

  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    const err = new Error(data.error || `Request failed (${response.status})`) as Error & {
      status?: number;
      payload?: unknown;
    };
    err.status = response.status;
    err.payload = data;
    throw err;
  }
  return data;
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > 3 * 1024 * 1024) {
      reject(new Error('Image file must be smaller than 3 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Unable to read selected image.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadImageFile(file: File): Promise<string> {
  const imageData = await fileToDataUrl(file);
  const res = await apiRequest<{ url: string }>('/api/uploads', {
    method: 'POST',
    body: JSON.stringify({ imageData }),
  });
  return res.url;
}
