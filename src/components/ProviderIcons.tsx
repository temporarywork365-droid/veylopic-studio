import React from 'react';
import {
  Blocks,
  CircuitBoard,
  Cloud,
  Compass,
  Cpu,
  Globe,
  HardDrive,
  Layers,
  Network,
  Radio,
} from 'lucide-react';
import type { ProviderId } from '../shared/types';

export interface ProviderIconMeta {
  bg: string;
  fg: string;
  border: string;
  label: string;
  shortLabel: string;
}

export const PROVIDER_VISUALS: Record<ProviderId, ProviderIconMeta> = {
  openai: {
    bg: 'bg-slate-900 dark:bg-white',
    fg: 'text-white dark:text-slate-900',
    border: 'border-slate-800 dark:border-slate-200',
    label: 'OpenAI',
    shortLabel: 'OAI',
  },
  anthropic: {
    bg: 'bg-[#FFF3EC] dark:bg-[#2F1D14]',
    fg: 'text-[#C86432] dark:text-[#F09A6A]',
    border: 'border-[#F4D9C8] dark:border-[#53311F]',
    label: 'Anthropic',
    shortLabel: 'ANT',
  },
  gemini: {
    bg: 'bg-[#EEF4FF] dark:bg-[#132145]',
    fg: 'text-[#3767F5] dark:text-[#7BA2FF]',
    border: 'border-[#D7E4FF] dark:border-[#243B73]',
    label: 'Google Gemini',
    shortLabel: 'GEM',
  },
  xai: {
    bg: 'bg-zinc-900 dark:bg-zinc-100',
    fg: 'text-white dark:text-zinc-900',
    border: 'border-zinc-700 dark:border-zinc-300',
    label: 'xAI Grok',
    shortLabel: 'XAI',
  },
  openrouter: {
    bg: 'bg-[#F1EDFF] dark:bg-[#241B4B]',
    fg: 'text-[#6D4AFF] dark:text-[#B4A4FF]',
    border: 'border-[#DDD4FF] dark:border-[#3A2B73]',
    label: 'OpenRouter',
    shortLabel: 'OR',
  },
  deepseek: {
    bg: 'bg-[#EAF3FF] dark:bg-[#11243E]',
    fg: 'text-[#2563EB] dark:text-[#60A5FA]',
    border: 'border-[#CEE1FF] dark:border-[#1E3B63]',
    label: 'DeepSeek',
    shortLabel: 'DS',
  },
  mistral: {
    bg: 'bg-[#FFF4E5] dark:bg-[#2E1F0C]',
    fg: 'text-[#D97706] dark:text-[#FBBF24]',
    border: 'border-[#FDE1BC] dark:border-[#503413]',
    label: 'Mistral',
    shortLabel: 'MIS',
  },
  groq: {
    bg: 'bg-[#FFF0EE] dark:bg-[#311715]',
    fg: 'text-[#E14A35] dark:text-[#FA8473]',
    border: 'border-[#FAD2CC] dark:border-[#542622]',
    label: 'Groq',
    shortLabel: 'GRQ',
  },
  ollama: {
    bg: 'bg-[#F3F4F6] dark:bg-[#1F2937]',
    fg: 'text-[#111827] dark:text-[#F9FAFB]',
    border: 'border-[#E5E7EB] dark:border-[#374151]',
    label: 'Ollama',
    shortLabel: 'OLL',
  },
  custom: {
    bg: 'bg-[#ECFEFF] dark:bg-[#0D2B33]',
    fg: 'text-[#0891B2] dark:text-[#39C9E8]',
    border: 'border-[#CFFAFE] dark:border-[#154A57]',
    label: 'Custom API',
    shortLabel: 'API',
  },
};

const symbols = {
  openai: Layers,
  anthropic: Blocks,
  gemini: Compass,
  xai: Radio,
  openrouter: Network,
  deepseek: Cloud,
  mistral: Cpu,
  groq: CircuitBoard,
  ollama: HardDrive,
  custom: Globe,
} satisfies Record<ProviderId, typeof Globe>;

export const ProviderGlyph: React.FC<{ providerId: ProviderId; className?: string }> = ({
  providerId,
  className = 'w-4 h-4',
}) => {
  const Symbol = symbols[providerId] ?? Globe;
  return <Symbol className={className} aria-hidden="true" />;
};

export const ProviderIcon: React.FC<{
  providerId: ProviderId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ providerId, size = 'md', className = '' }) => {
  const meta = PROVIDER_VISUALS[providerId] ?? PROVIDER_VISUALS.custom;
  const sizes = {
    xs: { box: 'w-5 h-5 rounded-md', icon: 'w-3 h-3' },
    sm: { box: 'w-7 h-7 rounded-lg', icon: 'w-3.5 h-3.5' },
    md: { box: 'w-9 h-9 rounded-xl', icon: 'w-4.5 h-4.5' },
    lg: { box: 'w-11 h-11 rounded-2xl', icon: 'w-5 h-5' },
  };
  const s = sizes[size];
  return (
    <span
      className={`inline-flex items-center justify-center border shrink-0 ${s.box} ${meta.bg} ${meta.fg} ${meta.border} ${className}`}
      title={meta.label}
    >
      <ProviderGlyph providerId={providerId} className={s.icon} />
    </span>
  );
};
