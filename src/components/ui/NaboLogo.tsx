'use client';

import React from 'react';

interface NaboLogoProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
  showGlow?: boolean;
}

export const NaboLogo: React.FC<NaboLogoProps> = ({
  size = 40,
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
      className={`shrink-0 drop-shadow-md ${className}`.trim()}
      {...props}
    >
      <defs>
        {/* Soft 3D Shadow Filter */}
        <filter id="piggy-3d-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#000000" floodOpacity="0.3" />
        </filter>

        <filter id="piggy-glow" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>

        {/* Outer Background Container */}
        <linearGradient id="piggy-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="50%" stopColor="#0a101d" />
          <stop offset="100%" stopColor="#050811" />
        </linearGradient>

        {/* 3D Gold Coin Gradient */}
        <linearGradient id="coin-gold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fffbeb" />
          <stop offset="25%" stopColor="#fde047" />
          <stop offset="60%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#ca8a04" />
        </linearGradient>

        <linearGradient id="coin-gold-inner" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#b45309" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#fef08a" />
        </linearGradient>

        {/* 3D Piggy Body Gradient (Emerald Jade & Gold Accent) */}
        <linearGradient id="piggy-body" x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="30%" stopColor="#10b981" />
          <stop offset="75%" stopColor="#059669" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>

        <linearGradient id="piggy-belly-highlight" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
        </linearGradient>

        {/* Snout Gradient */}
        <linearGradient id="piggy-snout" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="40%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>

        {/* Ear Gradient */}
        <linearGradient id="piggy-ear" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>

      {/* Rounded Container Card with 3D Border */}
      <rect
        x="5"
        y="5"
        width="110"
        height="110"
        rx="28"
        fill="url(#piggy-bg)"
        stroke="rgba(52, 211, 153, 0.4)"
        strokeWidth="2.5"
      />

      {showGlow && (
        <circle cx="60" cy="65" r="32" fill="#10b981" fillOpacity="0.2" />
      )}

      {/* ========================================================= */}
      {/* 1. GOLD COIN DROPPING INTO PIGGY BANK (Đồng xu thả vào hũ) */}
      {/* ========================================================= */}
      <g transform="translate(60, 24)" filter="url(#piggy-3d-shadow)">
        {/* Coin Outer Ring */}
        <ellipse cx="0" cy="0" rx="14" ry="14" fill="url(#coin-gold)" stroke="#fef08a" strokeWidth="1.2" />
        {/* Coin Inner Rim */}
        <ellipse cx="0" cy="0" rx="10" ry="10" fill="url(#coin-gold-inner)" />
        {/* Coin Center Currency/Star Symbol */}
        <path d="M0 -5L1.4 -1.4L5.2 -1.4L2.2 0.8L3.3 4.4L0 2.2L-3.3 4.4L-2.2 0.8L-5.2 -1.4L-1.4 -1.4Z" fill="#78350f" />
        {/* Coin Light Reflection */}
        <path d="M-9 -4C-7 -10 2 -11 7 -8" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.8" />
      </g>

      {/* Coin Motion Sparkles */}
      <circle cx="40" cy="22" r="1.5" fill="#fde047" />
      <circle cx="80" cy="20" r="1.8" fill="#fde047" />

      {/* ========================================================= */}
      {/* 2. PIGGY BANK BODY (Thân Heo Tiết Kiệm 3D Nổi Khối)       */}
      {/* ========================================================= */}
      {/* Back Tail (Đuôi xoắn may mắn) */}
      <path
        d="M22 68C17 66 15 60 18 56C21 52 26 55 24 59"
        stroke="#34d399"
        strokeWidth="3.5"
        strokeLinecap="round"
        fill="none"
      />

      {/* Piggy Feet (4 Chân vững chắc) */}
      <rect x="36" y="86" width="10" height="12" rx="5" fill="#047857" />
      <rect x="74" y="86" width="10" height="12" rx="5" fill="#047857" />
      <rect x="28" y="88" width="10" height="11" rx="5" fill="#065f46" />
      <rect x="66" y="88" width="10" height="11" rx="5" fill="#065f46" />

      {/* Main Piggy Body Sphere */}
      <ellipse
        cx="58"
        cy="68"
        rx="36"
        ry="28"
        fill="url(#piggy-body)"
        filter="url(#piggy-3d-shadow)"
      />

      {/* Top Slot on Piggy Back (Khe nhét tiền) */}
      <ellipse cx="60" cy="43" rx="11" ry="3" fill="#047857" stroke="#34d399" strokeWidth="1" />
      <ellipse cx="60" cy="43" rx="8" ry="1.5" fill="#022c22" />

      {/* Piggy Body Top 3D Highlight */}
      <path
        d="M34 60C40 48 76 48 82 60"
        stroke="url(#piggy-belly-highlight)"
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
      />

      {/* Left Ear */}
      <path
        d="M40 47C36 38 46 34 50 42Z"
        fill="url(#piggy-ear)"
        stroke="#d97706"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Right Ear */}
      <path
        d="M74 45C72 35 83 33 85 43Z"
        fill="url(#piggy-ear)"
        stroke="#d97706"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Friendly Eyes (Mắt cười hiền hòa) */}
      <circle cx="72" cy="61" r="3.2" fill="#0f172a" />
      <circle cx="73.2" cy="59.8" r="1.1" fill="#ffffff" />

      {/* Cute Piggy Snout (Mũi heo đựng vàng) */}
      <g filter="url(#piggy-3d-shadow)">
        <ellipse cx="88" cy="68" rx="11" ry="8.5" fill="url(#piggy-snout)" stroke="#fef08a" strokeWidth="1" />
        {/* Two Nostrils */}
        <ellipse cx="85.5" cy="68" rx="1.8" ry="2.6" fill="#78350f" />
        <ellipse cx="91" cy="68" rx="1.8" ry="2.6" fill="#78350f" />
      </g>

      {/* Cheerful Blush (Má hồng tài lộc) */}
      <ellipse cx="68" cy="69" rx="4.5" ry="2.5" fill="#f43f5e" fillOpacity="0.4" />

      {/* Engraved "NaBo" / "N" Monogram on Piggy Flank */}
      <circle cx="46" cy="68" r="8" fill="rgba(254, 240, 138, 0.2)" stroke="url(#coin-gold)" strokeWidth="1" />
      <path d="M42 73V63L49 73V63" stroke="#fef08a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};
