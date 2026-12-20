import React from 'react';
import { BRAND } from '../shared/brand';

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export const BrandLogoMark: React.FC<{ size?: number; className?: string }> = ({
  size = 30,
  className = '',
}) => (
  <img src="/icon.svg" width={size} height={size} alt="" className={className} style={{ flexShrink: 0 }} />
);

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, className = '' }) => (
  <span className={`inline-flex items-center gap-2.5 min-w-0 ${className}`}>
    <BrandLogoMark size={28} />
    {!compact && (
      <span className="font-semibold text-[15px] tracking-tight text-[#111827] dark:text-slate-50 whitespace-nowrap shrink-0">
        {BRAND.name}
      </span>
    )}
  </span>
);
