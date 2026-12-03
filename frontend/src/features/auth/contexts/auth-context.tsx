'use client';

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { TenantProfile } from '@/features/auth/types';

interface AuthContextValue {
  tenant: TenantProfile;
  setTenant: (tenant: TenantProfile) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  initialTenant: TenantProfile;
  children: ReactNode;
}

export function AuthProvider({ initialTenant, children }: AuthProviderProps) {
  const [tenant, setTenant] = useState<TenantProfile>(initialTenant);
  const [prevInitialTenant, setPrevInitialTenant] =
    useState<TenantProfile>(initialTenant);

  if (initialTenant !== prevInitialTenant) {
    setPrevInitialTenant(initialTenant);
    setTenant(initialTenant);
  }

  const value = useMemo(() => ({ tenant, setTenant }), [tenant]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth deve ser utilizado dentro de um AuthProvider');
  }

  return context;
}
