export const BRAND = {
  name: 'Veylopic Studio',
  shortName: 'Veylopic',
  tagline: 'Your Agents. Your Models. Your Infrastructure.',
  repoUrl:
    ((import.meta as ImportMeta & { env: Record<string, string> }).env?.VITE_REPO_URL || '').match(
      /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/,
    )?.[0] || 'https://github.com/temporarywork365-droid/veylopic-studio',
  license: 'MIT',
  version: '0.3.0',
  colors: {
    primary: '#3767F5',
    secondary: '#5B86FA',
    cyan: '#39C9E8',
    violet: '#9B8AFB',
    success: '#16A34A',
    warning: '#F59E0B',
    error: '#DC2626',
  },
} as const;
