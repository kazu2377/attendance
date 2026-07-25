/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#152238',
    background: '#F4F7FB',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E8F0FF',
    textSecondary: '#6B778C',
    primary: '#2864DC',
    primarySoft: '#E9F0FF',
    border: '#E5EAF2',
    success: '#18845B',
    successSoft: '#E6F6EF',
    warning: '#B65C16',
    warningSoft: '#FFF0DE',
    danger: '#C3414B',
  },
  dark: {
    text: '#F4F7FB',
    background: '#0F1726',
    backgroundElement: '#182235',
    backgroundSelected: '#243B68',
    textSecondary: '#AAB4C5',
    primary: '#78A2FF',
    primarySoft: '#1C315B',
    border: '#2A364B',
    success: '#62D5A6',
    successSoft: '#173D31',
    warning: '#FFB46B',
    warningSoft: '#4B321D',
    danger: '#FF8B93',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 12,
  four: 16,
  five: 24,
  six: 32,
  seven: 48,
} as const;

export const BottomTabInset = Platform.select({ ios: 76, android: 88, web: 92 }) ?? 80;
export const MaxContentWidth = 680;
