import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, clearAuthToken, saveAuthToken } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!localStorage.getItem('zetstore_auth_token')) {
      setLoading(false);
      return;
    }

    api
      .getCurrentUser()
      .then((data) => setUser(data.user))
      .catch((error) => {
        if (error.status === 401) {
          clearAuthToken();
          setUser(null);
        } else {
          console.error('Failed to restore sign-in session:', error.message);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const acceptSession = useCallback((session) => {
    saveAuthToken(session.token);
    setUser(session.user);
    return session.user;
  }, []);

  const signIn = useCallback(async (credentials) => {
    const session = await api.login(credentials);
    return acceptSession(session);
  }, [acceptSession]);

  const register = useCallback(async (details) => {
    const session = await api.register(details);
    return acceptSession(session);
  }, [acceptSession]);

  const updateProfile = useCallback(async (profile) => {
    const result = await api.updateProfile(profile);
    setUser(result.user);
    return result.user;
  }, []);

  const signOut = useCallback(async () => {
    try {
      if (localStorage.getItem('zetstore_auth_token')) {
        await api.logout();
      }
    } finally {
      clearAuthToken();
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, signIn, register, updateProfile, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
