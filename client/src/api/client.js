const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(
  /\/+$/,
  '',
);

export const QUEUE_UPDATED_EVENT = 'loan-award:queue-updated';

export function notifyQueueUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(QUEUE_UPDATED_EVENT));
  }
}

export function getToken() {
  return localStorage.getItem('loan_award_token');
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('loan_award_token', token);
  } else {
    localStorage.removeItem('loan_award_token');
  }
}

export async function apiRequest(path, options = {}) {
  const token = getToken();
  const headers = new Headers(options.headers || {});

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 401 && path !== '/auth/login') {
    setToken(null);
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const rawMessage =
      (typeof data === 'object' && data?.message) ||
      `Request failed with status ${response.status}`;
    const message = Array.isArray(rawMessage)
      ? rawMessage.join(', ')
      : rawMessage;
    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  const method = String(options.method || 'GET').toUpperCase();
  if (method !== 'GET' && path.startsWith('/letters')) {
    notifyQueueUpdated();
  }

  return data;
}

export function fetchQueueCounts() {
  return apiRequest('/letters/queue-counts');
}

export async function fetchDocumentBlobUrl(letterId) {
  const token = getToken();
  const response = await fetch(`${API_BASE}/letters/${letterId}/document`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    throw new Error('Could not load attached document');
  }

  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

function buildFilterQuery(filters = {}) {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.search) params.set('search', filters.search);
  if (filters.vendor) params.set('vendor', filters.vendor);
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function fetchAnalytics(filters = {}) {
  return apiRequest(`/letters/analytics${buildFilterQuery(filters)}`);
}

export async function downloadLettersCsv(filters = {}) {
  const token = getToken();
  const qs = buildFilterQuery(filters);
  const response = await fetch(`${API_BASE}/letters/export${qs}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (response.status === 401) {
    setToken(null);
  }

  if (!response.ok) {
    let message = `Export failed with status ${response.status}`;
    try {
      const errData = await response.json();
      if (errData?.message) {
        message = Array.isArray(errData.message)
          ? errData.message.join(', ')
          : errData.message;
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(message);
  }

  const disposition = response.headers.get('content-disposition') || '';
  const match = /filename="?([^"]+)"?/i.exec(disposition);
  const fileName = match?.[1] || 'loan-awards-export.csv';

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);

  return fileName;
}
