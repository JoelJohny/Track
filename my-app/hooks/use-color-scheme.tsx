import React, { createContext, useContext, useState, useEffect } from 'react';
import { useColorScheme as useNativeColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

type ThemePreference = 'light' | 'dark' | 'system';

const THEME_MODE_STORAGE_KEY = 'travel-tracker-theme-mode';

type ThemeContextType = {
  theme: 'light' | 'dark';
  mode: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  isSystem: boolean;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const isThemePreference = (value: string | null): value is ThemePreference => {
  return value === 'light' || value === 'dark' || value === 'system';
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemTheme = useNativeColorScheme() ?? 'light';
  const [internalTheme, setInternalTheme] = useState<ThemePreference>('system');
  const activeTheme = internalTheme === 'system' ? systemTheme : internalTheme;

  useEffect(() => {
    let isMounted = true;

    AsyncStorage.getItem(THEME_MODE_STORAGE_KEY)
      .then((value) => {
        if (!isMounted || !isThemePreference(value)) {
          return;
        }

        setInternalTheme(value);
      })
      .catch(() => {
        // Ignore read errors and keep system mode.
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(THEME_MODE_STORAGE_KEY, internalTheme).catch(() => {
      // Ignore write errors to avoid blocking theme changes.
    });
  }, [internalTheme]);

  return (
    <ThemeContext.Provider
      value={{
        theme: activeTheme,
        mode: internalTheme,
        setTheme: setInternalTheme,
        isSystem: internalTheme === 'system'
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
  if (context) {
    return context.theme;
  }

  // Fallback when no custom theme provider is available.
  const systemTheme = useNativeColorScheme();
  return systemTheme ?? 'light';
}
