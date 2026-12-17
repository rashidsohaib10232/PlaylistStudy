import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { getThemePreference, saveThemePreference } from './cache';

export interface ThemeColors {
  mode: 'dark' | 'light';
  bg: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
}

const DARK_COLORS: ThemeColors = {
  mode: 'dark',
  bg: '#09090B',
  surface: '#131316',
  surfaceElevated: '#1E1E24',
  border: '#27272A',
  text: '#FAFAFA',
  textMuted: '#A1A1AA',
  accent: '#6366F1',
  accentText: '#FFFFFF',
  accentSoft: 'rgba(99, 102, 241, 0.16)',
  success: '#22C55E',
  successSoft: 'rgba(34, 197, 94, 0.14)',
  danger: '#EF4444',
  dangerSoft: 'rgba(239, 68, 68, 0.14)',
  warning: '#F59E0B',
  warningSoft: 'rgba(245, 158, 11, 0.14)',
};

const LIGHT_COLORS: ThemeColors = {
  mode: 'light',
  bg: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceElevated: '#F1F5F9',
  border: '#E2E8F0',
  text: '#09090B',
  textMuted: '#64748B',
  accent: '#6366F1',
  accentText: '#FFFFFF',
  accentSoft: 'rgba(99, 102, 241, 0.12)',
  success: '#16A34A',
  successSoft: 'rgba(22, 163, 74, 0.12)',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.12)',
  warning: '#D97706',
  warningSoft: 'rgba(217, 119, 6, 0.12)',
};

interface ThemeContextValue {
  colors: ThemeColors;
  isDark: boolean;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  colors: DARK_COLORS,
  isDark: true,
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    getThemePreference().then(setMode);
  }, []);

  const toggleTheme = useCallback(() => {
    setMode((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      saveThemePreference(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      colors: mode === 'dark' ? DARK_COLORS : LIGHT_COLORS,
      isDark: mode === 'dark',
      toggleTheme,
    }),
    [mode, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
