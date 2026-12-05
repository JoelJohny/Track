import React, { createContext, useCallback, useContext, useState, useEffect } from 'react';
import { useColorScheme as useNativeColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

type ThemePreference = 'light' | 'dark' | 'system';

const THEME_MODE_STORAGE_KEY = 'travel-tracker-theme-mode';

type ThemeContextType = {
  theme: 'light' | 'dark';
  mode: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  isSystem: boolean;
  // False until the saved preference has been read; the root layout keeps the
  // splash screen up until then so the wrong theme never flashes.
  isLoaded: boolean;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const isThemePreference = (value: string | null): value is ThemePreference => {
  return value === 'light' || value === 'dark' || value === 'system';
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemTheme = useNativeColorScheme() ?? 'light';
  const [internalTheme, setInternalTheme] = useState<ThemePreference>('system');
  const [isLoaded, setIsLoaded] = useState(false);
  const activeTheme = internalTheme === 'system' ? systemTheme : internalTheme;

  useEffect(() => {
    let isMounted = true;

    AsyncStorage.getItem(THEME_MODE_STORAGE_KEY)
      .then((value) => {
        if (isMounted && isThemePreference(value)) {
          setInternalTheme(value);
        }
      })
      .catch(() => {
        // Ignore read errors and keep system mode.
      })
      .finally(() => {
        if (isMounted) {
          setIsLoaded(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Persist only on an explicit change. Writing from an effect would also run on
  // mount and could save 'system' over the stored choice before it was read.
  const setTheme = useCallback((theme: ThemePreference) => {
    setInternalTheme(theme);
    AsyncStorage.setItem(THEME_MODE_STORAGE_KEY, theme).catch(() => {
      // Ignore write errors to avoid blocking theme changes.
    });
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme: activeTheme,
        mode: internalTheme,
        setTheme,
        isSystem: internalTheme === 'system',
        isLoaded,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeContext() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useThemeContext must be used within a ThemeProvider');
  }
  return context;
}

export function useColorScheme() {
  const context = useContext(ThemeContext);
  const systemTheme = useNativeColorScheme();

  // Fallback when no custom theme provider is available.
  return context ? context.theme : systemTheme ?? 'light';
}
