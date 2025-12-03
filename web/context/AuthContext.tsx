'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { auth, user as userApi } from '@/lib/api';
import toast from 'react-hot-toast';

interface User {
  id: string;
  email: string;
  name: string;
  phone?: string;
  linkedinUrl?: string;
  githubUrl?: string;
  portfolioUrl?: string;
  location?: string;
  currentCompany?: string;
  currentTitle?: string;
  resumeUrl?: string;
  targetRole?: string;
  experienceLevel?: string;
  yearsExperience?: number;
  preferredLocations?: string[];
  workAuthorization?: string;
  visaSponsorshipNeeded?: boolean;
  openToRelocation?: boolean;
  skills?: string[];
  education?: string;
  certifications?: string[];
  salaryExpectation?: number;
  willingToRelocate?: boolean;
  onboardingComplete?: boolean;
  qnaWhyThisRole?: string;
  qnaTellMeAboutYourself?: string;
  qnaStrengths?: string;
  qnaProjectHighlight?: string;
  qnaCareerGoals?: string;
  applicationProfile?: any;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name: string) => Promise<void>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const getErrorMessage = (error: unknown, fallback: string) => {
    if (typeof error === 'object' && error !== null && 'response' in error) {
      const response = (error as { response?: { data?: { message?: string } } }).response;
      const message = response?.data?.message;
      if (typeof message === 'string') {
        return message;
      }
    }
    if (error instanceof Error && error.message) {
      return error.message;
    }
    return fallback;
  };

  useEffect(() => {
    console.log('[AuthContext] Initializing...');
    // Check if user is logged in
    const token = localStorage.getItem('token');
    console.log('[AuthContext] Token exists:', !!token);

    if (token) {
      // Ensure token is also in cookie
      document.cookie = `token=${token}; path=/; max-age=${60 * 60 * 24 * 7}; SameSite=Lax`;
      console.log('[AuthContext] Loading user profile...');
      loadUser();
    } else {
      console.log('[AuthContext] No token, setting loading to false');
      setLoading(false);
    }
  }, []);

  const loadUser = async () => {
    try {
      console.log('[AuthContext] Fetching user profile from API...');
      const response = await userApi.getProfile();
      console.log('[AuthContext] User profile loaded:', response.data.email);
      setUser(response.data);
      return response.data as User;
    } catch (error: any) {
      // 401 is expected when token is expired/invalid - just clear and redirect to login
      if (error.response?.status === 401) {
        console.log('[AuthContext] Token expired or invalid, clearing auth state');
      } else {
        console.error('[AuthContext] Failed to load user:', error.response?.status, error.message);
      }
      localStorage.removeItem('token');
      document.cookie = 'token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
      setUser(null);
    } finally {
      console.log('[AuthContext] Setting loading to false');
      setLoading(false);
    }
  };

  const login = async (email: string, password: string) => {
    try {
      const response = await auth.login({ email, password });
      const token = response.data.access_token;

      // Store in both localStorage and cookie
      localStorage.setItem('token', token);
      document.cookie = `token=${token}; path=/; max-age=${60 * 60 * 24 * 7}; SameSite=Lax`;

      const profile = await loadUser();
      toast.success('Welcome back!');
      if (profile?.onboardingComplete) {
        router.push('/jobs');
      } else {
        router.push('/onboarding');
      }
    } catch (error) {
      toast.error(getErrorMessage(error, 'Login failed'));
      throw error;
    }
  };

  const signup = async (email: string, password: string, name: string) => {
    try {
      const response = await auth.signup({ email, password, name });
      const token = response.data.access_token;

      // Store in both localStorage and cookie
      localStorage.setItem('token', token);
      document.cookie = `token=${token}; path=/; max-age=${60 * 60 * 24 * 7}; SameSite=Lax`;

      await loadUser();
      toast.success('Account created successfully!');
      router.push('/onboarding');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Signup failed'));
      throw error;
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    // Clear cookie by setting it to expire
    document.cookie = 'token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    setUser(null);
    toast.success('Logged out successfully');
    router.push('/');
  };

  const refreshProfile = async (): Promise<void> => {
    await loadUser();
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, signup, logout, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
