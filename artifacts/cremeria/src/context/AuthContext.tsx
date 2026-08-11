import React, { createContext, useContext, useEffect } from 'react';
import { useGetMe, getGetMeQueryKey, User } from '@workspace/api-client-react';
import { useLocation } from 'wouter';

type AuthContextType = {
  user: User | undefined;
  isLoading: boolean;
};

const AuthContext = createContext<AuthContextType>({ user: undefined, isLoading: true });

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [location, setLocation] = useLocation();
  const { data: user, isLoading, isError } = useGetMe({ query: { retry: false, queryKey: getGetMeQueryKey() } });

  useEffect(() => {
    if (isError && location !== '/login') {
      setLocation('/login');
    }
  }, [isError, location, setLocation]);

  return (
    <AuthContext.Provider value={{ user, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
