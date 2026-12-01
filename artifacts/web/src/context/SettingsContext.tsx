import { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';
export type NavigationLayout = 'expanded' | 'compact';
export type FontScale = 'small' | 'standard' | 'large';
export type CornerStyle = 'rounded' | 'balanced' | 'crisp';
export type AccentColor =
  | 'navy'
  | 'teal'
  | 'violet'
  | 'rose'
  | 'emerald'
  | 'orange'
  | 'cyan'
  | 'plum'
  | 'gold'
  | 'blue'
  | 'indigo'
  | 'lavender'
  | 'mint'
  | 'coral'
  | 'slate'
  | 'lime'
  | 'burgundy';
export type MusicLayout = 'split' | 'player-first' | 'library-first';
export type ContrastPreference = 'standard' | 'high';
export type PlaybackSpeed = 0.75 | 1 | 1.25 | 1.5 | 2;

interface AppearanceSettings {
  theme: ThemePreference;
  navigationLayout: NavigationLayout;
  fontScale: FontScale;
  cornerStyle: CornerStyle;
  accentColor: AccentColor;
  musicLayout: MusicLayout;
  highContrast: boolean;
  reduceMotion: boolean;
  autoplayNext: boolean;
  playbackVolume: number;
  playbackSpeed: PlaybackSpeed;
}

interface SettingsContextValue extends AppearanceSettings {
  updateSettings: (settings: Partial<AppearanceSettings>) => void;
  resetSettings: () => void;
}

const STORAGE_KEY = 'yc_appearance_settings';

const DEFAULT_SETTINGS: AppearanceSettings = {
  theme: 'system',
  navigationLayout: 'expanded',
  fontScale: 'standard',
  cornerStyle: 'balanced',
  accentColor: 'navy',
  musicLayout: 'split',
  highContrast: false,
  reduceMotion: false,
  autoplayNext: true,
  playbackVolume: 75,
  playbackSpeed: 1,
};

const ACCENT_COLORS: Record<AccentColor, { light: string; dark: string }> = {
  navy: { light: '228 57% 23%', dark: '42 48% 55%' },
  teal: { light: '173 72% 32%', dark: '173 60% 58%' },
  violet: { light: '263 65% 48%', dark: '263 70% 72%' },
  rose: { light: '343 70% 38%', dark: '343 78% 70%' },
  emerald: { light: '155 72% 28%', dark: '155 64% 58%' },
  orange: { light: '23 82% 36%', dark: '25 90% 64%' },
  cyan: { light: '190 82% 30%', dark: '190 82% 60%' },
  plum: { light: '291 58% 36%', dark: '291 65% 70%' },
  gold: { light: '37 78% 34%', dark: '43 78% 63%' },
  blue: { light: '215 78% 40%', dark: '211 85% 68%' },
  indigo: { light: '238 62% 43%', dark: '237 75% 72%' },
  lavender: { light: '271 52% 43%', dark: '270 70% 76%' },
  mint: { light: '161 66% 32%', dark: '158 62% 62%' },
  coral: { light: '9 76% 42%', dark: '11 82% 68%' },
  slate: { light: '215 25% 35%', dark: '215 22% 72%' },
  lime: { light: '85 72% 30%', dark: '84 66% 62%' },
  burgundy: { light: '340 62% 34%', dark: '340 62% 68%' },
};

const CORNER_RADII: Record<CornerStyle, string> = {
  rounded: '0.875rem',
  balanced: '0.5rem',
  crisp: '0.25rem',
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

function readSettings(): AppearanceSettings {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return DEFAULT_SETTINGS;
    const parsed: Partial<AppearanceSettings> = JSON.parse(saved);
    return {
      theme: parsed.theme === 'light' || parsed.theme === 'dark' ? parsed.theme : 'system',
      navigationLayout: parsed.navigationLayout === 'compact' ? 'compact' : 'expanded',
      fontScale: parsed.fontScale === 'small' || parsed.fontScale === 'large' ? parsed.fontScale : 'standard',
      cornerStyle: parsed.cornerStyle === 'rounded' || parsed.cornerStyle === 'crisp'
        ? parsed.cornerStyle
        : 'balanced',
      accentColor: parsed.accentColor && parsed.accentColor in ACCENT_COLORS ? parsed.accentColor : 'navy',
      musicLayout: parsed.musicLayout === 'player-first' || parsed.musicLayout === 'library-first'
        ? parsed.musicLayout
        : 'split',
      highContrast: parsed.highContrast === true,
      reduceMotion: parsed.reduceMotion === true,
      autoplayNext: parsed.autoplayNext !== false,
      playbackVolume: typeof parsed.playbackVolume === 'number'
        ? Math.min(100, Math.max(0, parsed.playbackVolume))
        : DEFAULT_SETTINGS.playbackVolume,
      playbackSpeed: parsed.playbackSpeed === 0.75
        || parsed.playbackSpeed === 1.25
        || parsed.playbackSpeed === 1.5
        || parsed.playbackSpeed === 2
        ? parsed.playbackSpeed
        : 1,
    };
  } catch (error) {
    console.warn('Could not read saved appearance settings; using defaults.', error);
    return DEFAULT_SETTINGS;
  }
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppearanceSettings>(readSettings);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (error) {
      console.error('Could not save appearance settings.', error);
    }

    const root = document.documentElement;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isDark = settings.theme === 'dark' || (settings.theme === 'system' && prefersDark.matches);
      root.classList.toggle('dark', isDark);
      const accent = ACCENT_COLORS[settings.accentColor][isDark ? 'dark' : 'light'];
      root.style.setProperty('--primary', accent);
      root.style.setProperty('--ring', accent);
    };
    applyTheme();
    root.dataset.navigation = settings.navigationLayout;
    root.dataset.contrast = settings.highContrast ? 'high' : 'standard';
    root.dataset.reduceMotion = String(settings.reduceMotion);
    root.style.setProperty('--radius', CORNER_RADII[settings.cornerStyle]);
    root.style.fontSize = settings.fontScale === 'small' ? '14px' : settings.fontScale === 'large' ? '18px' : '';
    if (settings.theme === 'system') {
      prefersDark.addEventListener('change', applyTheme);
      return () => prefersDark.removeEventListener('change', applyTheme);
    }
    return undefined;
  }, [settings]);

  const value = useMemo<SettingsContextValue>(
    () => ({
      ...settings,
      updateSettings: (next) => setSettings((current) => ({ ...current, ...next })),
      resetSettings: () => setSettings(DEFAULT_SETTINGS),
    }),
    [settings],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}
