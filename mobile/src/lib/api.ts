import type {
  LoginResponse,
  StudentDashboardData,
  SubmitReportInput,
} from '@/types/api';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/u, '') ?? '';
const REQUEST_TIMEOUT_MS = 15_000;

type ErrorPayload = {
  error?: string;
  passwordChangeRequired?: boolean;
};

export class ApiError extends Error {
  status: number;
  passwordChangeRequired: boolean;

  constructor(message: string, status = 0, passwordChangeRequired = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.passwordChangeRequired = passwordChangeRequired;
  }
}

export function getApiHostLabel() {
  if (!API_BASE_URL) {
    return '接続先未設定';
  }

  try {
    return new URL(API_BASE_URL).host;
  } catch {
    return API_BASE_URL;
  }
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST';
    token?: string;
    body?: unknown;
  } = {},
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(
      'API接続先が設定されていません。mobile/.env.local の EXPO_PUBLIC_API_URL を確認してください。',
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
    const payload = (await response.json().catch(() => ({}))) as ErrorPayload & T;

    if (!response.ok) {
      throw new ApiError(
        payload.error ?? 'サーバーとの通信に失敗しました。',
        response.status,
        Boolean(payload.passwordChangeRequired),
      );
    }

    return payload;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError('サーバーからの応答がありません。通信環境を確認してください。');
    }
    throw new ApiError('サーバーへ接続できません。APIのURLと通信環境を確認してください。');
  } finally {
    clearTimeout(timeout);
  }
}

export function login(loginId: string, password: string) {
  return apiRequest<LoginResponse>('/api/mobile/auth/login', {
    method: 'POST',
    body: { loginId, password },
  });
}

export function getDashboard(token: string) {
  return apiRequest<StudentDashboardData>('/api/mobile/dashboard', { token });
}

export function submitReport(token: string, input: SubmitReportInput) {
  return apiRequest<{ id: string }>('/api/mobile/reports', {
    method: 'POST',
    token,
    body: input,
  });
}

export function changeInitialPassword(
  token: string,
  input: {
    currentPassword: string;
    newPassword: string;
    newPasswordConfirmation: string;
  },
) {
  return apiRequest<{ ok: true; message: string }>('/api/mobile/auth/password', {
    method: 'POST',
    token,
    body: input,
  });
}

export function logout(token: string) {
  return apiRequest<{ ok: true }>('/api/mobile/auth/logout', {
    method: 'POST',
    token,
  });
}
