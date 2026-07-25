import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  ApiError,
  changeInitialPassword,
  getDashboard,
  login as requestLogin,
  logout as requestLogout,
  submitReport as requestSubmitReport,
} from '@/lib/api';
import {
  deleteStoredToken,
  getStoredToken,
  storeToken,
} from '@/lib/token-storage';
import type { StudentDashboardData, SubmitReportInput } from '@/types/api';

type AuthStatus =
  | 'loading'
  | 'signedOut'
  | 'passwordChangeRequired'
  | 'signedIn'
  | 'connectionError';

type AuthContextValue = {
  status: AuthStatus;
  dashboard: StudentDashboardData | null;
  error: string | null;
  busy: boolean;
  login: (loginId: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  submitReport: (input: SubmitReportInput) => Promise<void>;
  changePassword: (input: {
    currentPassword: string;
    newPassword: string;
    newPasswordConfirmation: string;
  }) => Promise<string>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : '処理に失敗しました。';
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [token, setToken] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<StudentDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadDashboard = useCallback(async (sessionToken: string) => {
    try {
      const nextDashboard = await getDashboard(sessionToken);
      setDashboard(nextDashboard);
      setError(null);
      setStatus('signedIn');
    } catch (loadError) {
      if (
        loadError instanceof ApiError &&
        (loadError.status === 428 || loadError.passwordChangeRequired)
      ) {
        setDashboard(null);
        setError(null);
        setStatus('passwordChangeRequired');
        return;
      }
      if (loadError instanceof ApiError && loadError.status === 401) {
        await deleteStoredToken();
        setToken(null);
        setDashboard(null);
        setError(null);
        setStatus('signedOut');
        return;
      }
      setError(messageFrom(loadError));
      setStatus('connectionError');
    }
  }, []);

  useEffect(() => {
    let active = true;

    void (async () => {
      const storedToken = await getStoredToken();
      if (!active) return;
      if (!storedToken) {
        setStatus('signedOut');
        return;
      }
      setToken(storedToken);
      await loadDashboard(storedToken);
    })();

    return () => {
      active = false;
    };
  }, [loadDashboard]);

  const login = useCallback(
    async (loginId: string, password: string) => {
      setBusy(true);
      setError(null);
      try {
        const response = await requestLogin(loginId, password);
        await storeToken(response.token);
        setToken(response.token);
        if (response.user.passwordChangeRequired) {
          setDashboard(null);
          setStatus('passwordChangeRequired');
          return;
        }
        await loadDashboard(response.token);
      } catch (loginError) {
        setError(messageFrom(loginError));
        throw loginError;
      } finally {
        setBusy(false);
      }
    },
    [loadDashboard],
  );

  const logout = useCallback(async () => {
    setBusy(true);
    try {
      if (token) {
        await requestLogout(token).catch(() => undefined);
      }
    } finally {
      await deleteStoredToken();
      setToken(null);
      setDashboard(null);
      setError(null);
      setStatus('signedOut');
      setBusy(false);
    }
  }, [token]);

  const refresh = useCallback(async () => {
    if (!token) {
      setStatus('signedOut');
      return;
    }
    setBusy(true);
    await loadDashboard(token);
    setBusy(false);
  }, [loadDashboard, token]);

  const submitReport = useCallback(
    async (input: SubmitReportInput) => {
      if (!token) {
        throw new ApiError('ログインが必要です。', 401);
      }
      setBusy(true);
      try {
        await requestSubmitReport(token, input);
        await loadDashboard(token);
      } finally {
        setBusy(false);
      }
    },
    [loadDashboard, token],
  );

  const changePassword = useCallback(
    async (input: {
      currentPassword: string;
      newPassword: string;
      newPasswordConfirmation: string;
    }) => {
      if (!token) {
        throw new ApiError('ログインが必要です。', 401);
      }
      setBusy(true);
      try {
        const response = await changeInitialPassword(token, input);
        await deleteStoredToken();
        setToken(null);
        setDashboard(null);
        setError(null);
        setStatus('signedOut');
        return response.message;
      } finally {
        setBusy(false);
      }
    },
    [token],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      dashboard,
      error,
      busy,
      login,
      logout,
      refresh,
      submitReport,
      changePassword,
    }),
    [
      busy,
      changePassword,
      dashboard,
      error,
      login,
      logout,
      refresh,
      status,
      submitReport,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
