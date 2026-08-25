'use client';

import React from 'react';

interface NaboLogoProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
  showGlow?: boolean;
}

export const NaboLogo: React.FC<NaboLogoProps> = ({
  size = 38,
  showGlow = true,
  className = '',
  ...props
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`.trim()}
      {...props}
    >
      <defs>
        <filter id="v2-wealth-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>

        <linearGradient id="v2-wealth-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0d1b18" />
          <stop offset="50%" stopColor="#081412" />
          <stop offset="100%" stopColor="#040b0a" />
        </linearGradient>

        <linearGradient id="v2-emerald-grad" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="40%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>

        <linearGradient id="v2-gold-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="35%" stopColor="#fbbf24" />
          <stop offset="70%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>

        <linearGradient id="v2-border-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgba(52, 211, 153, 0.7)" />
          <stop offset="50%" stopColor="rgba(251, 191, 36, 0.5)" />
          <stop offset="100%" stopColor="rgba(5, 150, 105, 0.3)" />
        </linearGradient>
      </defs>

      {/* Outer Shield of Wealth Protection */}
      <rect
        x="6"
        y="6"
        width="108"
        height="108"
        rx="28"
        fill="url(#v2-wealth-bg)"
        stroke="url(#v2-border-grad)"
        strokeWidth="2.5"
      />

      {showGlow && (
        <>
          <circle cx="40" cy="40" r="30" fill="#10b981" fillOpacity="0.16" />
          <circle cx="80" cy="80" r="30" fill="#f59e0b" fillOpacity="0.14" />
        </>
      )}

      {/* Growth Sprout & Savings Pillar (N-Pillar) */}
      <path
        d="M34 86V34C34 30.6863 36.6863 28 40 28H44C47.3137 28 50 30.6863 50 34V86C50 89.3137 47.3137 92 44 92H40C36.6863 92 34 89.3137 34 86Z"
        fill="url(#v2-emerald-grad)"
        filter={showGlow ? "url(#v2-wealth-glow)" : undefined}
      />

      {/* Diagonal Sprout Vector (Tăng trưởng tài sản) */}
      <path
        d="M46 38L72 74C74 76.5 78 75.5 78 72V34C78 30.6863 80.6863 28 84 28H86"
        stroke="url(#v2-emerald-grad)"
        strokeWidth="9.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Upper Vault Arc (B Loop 1) */}
      <path
        d="M50 36H68C76.8366 36 84 41.3726 84 48C84 54.6274 76.8366 60 68 60H50"
        stroke="url(#v2-gold-grad)"
        strokeWidth="8.5"
        strokeLinecap="round"
      />

      {/* Lower Vault Arc (B Loop 2) */}
      <path
        d="M50 60H72C81.9411 60 90 66.268 90 74C90 81.732 81.9411 88 72 88H46"
        stroke="url(#v2-gold-grad)"
        strokeWidth="8.5"
        strokeLinecap="round"
      />

      {/* Wealth Gold Coin in upper right */}
      <circle cx="86" cy="30" r="7" fill="url(#v2-gold-grad)" />
      <circle cx="86" cy="30" r="3.5" stroke="#78350f" strokeWidth="1.5" fill="none" />
      <rect x="85.2" y="27.5" width="1.6" height="5" rx="0.8" fill="#78350f" />
    </svg>
  );
};
