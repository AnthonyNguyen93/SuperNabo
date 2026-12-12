'use client';

import React, { useId } from 'react';

interface NaboLogoProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
  showGlow?: boolean;
}

/**
 * SuperNaBo logo: heo cơ bắp flex hai tay, tông xanh dương fintech.
 * Vẽ hoàn toàn bằng SVG để sắc nét ở mọi kích thước, kể cả header 32px.
 */
export const NaboLogo: React.FC<NaboLogoProps> = ({
  size = 40,
  showGlow = true,
  className = '',
  ...props
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="SuperNaBo muscular pig logo"
      className={`shrink-0 drop-shadow-md ${className}`.trim()}
      {...props}
    >
  <defs>
    <linearGradient id={`${uid}-muscular-pig-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#2563eb" />
      <stop offset="55%" stopColor="#1e40af" />
      <stop offset="100%" stopColor="#172554" />
    </linearGradient>
    <linearGradient id={`${uid}-muscular-pig-body`} x1="15%" y1="0%" x2="85%" y2="100%">
      <stop offset="0%" stopColor="#bae6fd" />
      <stop offset="38%" stopColor="#38bdf8" />
      <stop offset="78%" stopColor="#2563eb" />
      <stop offset="100%" stopColor="#1d4ed8" />
    </linearGradient>
    <linearGradient id={`${uid}-muscular-pig-arm`} x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#7dd3fc" />
      <stop offset="55%" stopColor="#0ea5e9" />
      <stop offset="100%" stopColor="#1d4ed8" />
    </linearGradient>
    <linearGradient id={`${uid}-muscular-pig-snout`} x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#fbcfe8" />
      <stop offset="100%" stopColor="#f472b6" />
    </linearGradient>
    <linearGradient id={`${uid}-muscular-pig-coin`} x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#fef9c3" />
      <stop offset="45%" stopColor="#facc15" />
      <stop offset="100%" stopColor="#d97706" />
    </linearGradient>
  </defs>
  <rect x="4" y="4" width="112" height="112" rx="28" fill="url(#${uid}-muscular-pig-bg)" stroke="#60a5fa" strokeOpacity="0.65" strokeWidth="2.5" />
  {showGlow && <circle cx="60" cy="64" r="43" fill="#38bdf8" fillOpacity="0.16" />}
  {/* Flexed arms: raised fists, thick forearms and oversized biceps */}
  <g stroke="#172554" strokeWidth="3" strokeLinejoin="round">
    <path d="M18 39C14 52 19 65 32 71L40 58C31 54 26 48 25 39Z" fill="url(#${uid}-muscular-pig-arm)" />
    <path d="M102 39C106 52 101 65 88 71L80 58C89 54 94 48 95 39Z" fill="url(#${uid}-muscular-pig-arm)" />
    <ellipse cx="27" cy="62" rx="15" ry="20" transform="rotate(-24 27 62)" fill="url(#${uid}-muscular-pig-arm)" />
    <ellipse cx="93" cy="62" rx="15" ry="20" transform="rotate(24 93 62)" fill="url(#${uid}-muscular-pig-arm)" />
    <circle cx="18" cy="34" r="10" fill="#7dd3fc" />
    <circle cx="102" cy="34" r="10" fill="#7dd3fc" />
  </g>
  <path d="M19 51C23 45 30 44 35 49" fill="none" stroke="#e0f2fe" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
  <path d="M101 51C97 45 90 44 85 49" fill="none" stroke="#e0f2fe" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
  {/* Broad torso */}
  <path d="M35 66C39 56 49 52 60 52C71 52 81 56 85 66L82 101C81 108 39 108 38 101Z" fill="url(#${uid}-muscular-pig-body)" stroke="#172554" strokeWidth="3" strokeLinejoin="round" />
  {/* Pecs and abs */}
  <path d="M42 71C47 66 55 66 59 71M61 71C65 66 73 66 78 71" fill="none" stroke="#172554" strokeWidth="2.6" strokeLinecap="round" opacity="0.72" />
  <path d="M60 86V101M48 91H72M49 97H71" fill="none" stroke="#172554" strokeWidth="2.3" strokeLinecap="round" opacity="0.55" />
  <circle cx="60" cy="79" r="6.5" fill="url(#${uid}-muscular-pig-coin)" stroke="#fef08a" strokeWidth="1.2" />
  <path d="M57.5 82V76L62.5 82V76" fill="none" stroke="#78350f" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  {/* Ears and head */}
  <path d="M40 38C34 27 43 20 50 29L45 42Z" fill="#38bdf8" stroke="#172554" strokeWidth="3" strokeLinejoin="round" />
  <path d="M80 38C86 27 77 20 70 29L75 42Z" fill="#38bdf8" stroke="#172554" strokeWidth="3" strokeLinejoin="round" />
  <path d="M42 34C39 29 43 26 46 30L44 37Z" fill="#f9a8d4" />
  <path d="M78 34C81 29 77 26 74 30L76 37Z" fill="#f9a8d4" />
  <ellipse cx="60" cy="47" rx="27" ry="23" fill="url(#${uid}-muscular-pig-body)" stroke="#172554" strokeWidth="3" />
  {/* Training headband with gold coin */}
  <path d="M35 39Q60 28 85 39L83 48Q60 38 37 48Z" fill="#172554" />
  <circle cx="60" cy="38" r="6" fill="url(#${uid}-muscular-pig-coin)" stroke="#fef08a" strokeWidth="1" />
  <path d="M60 34.8L61 37L63.3 37.1L61.5 38.5L62.1 40.7L60 39.4L57.9 40.7L58.5 38.5L56.7 37.1L59 37Z" fill="#78350f" />
  {/* Determined cute face */}
  <path d="M42 48L52 51M78 48L68 51" stroke="#172554" strokeWidth="3" strokeLinecap="round" />
  <circle cx="48" cy="54" r="3" fill="#0f172a" />
  <circle cx="72" cy="54" r="3" fill="#0f172a" />
  <circle cx="49" cy="53" r="1" fill="#ffffff" />
  <circle cx="73" cy="53" r="1" fill="#ffffff" />
  <ellipse cx="60" cy="61" rx="13" ry="9" fill="url(#${uid}-muscular-pig-snout)" stroke="#be185d" strokeWidth="2.2" />
  <ellipse cx="55.5" cy="61" rx="2" ry="3" fill="#831843" />
  <ellipse cx="64.5" cy="61" rx="2" ry="3" fill="#831843" />
  <ellipse cx="40" cy="61" rx="4.5" ry="2.6" fill="#f472b6" fillOpacity="0.5" />
  <ellipse cx="80" cy="61" rx="4.5" ry="2.6" fill="#f472b6" fillOpacity="0.5" />
  {/* Feet */}
  <ellipse cx="46" cy="108" rx="10" ry="5" fill="#1d4ed8" stroke="#172554" strokeWidth="2.5" />
  <ellipse cx="74" cy="108" rx="10" ry="5" fill="#1d4ed8" stroke="#172554" strokeWidth="2.5" />
  <circle cx="24" cy="18" r="1.8" fill="#fde047" />
  <circle cx="96" cy="17" r="2.2" fill="#fde047" />
    </svg>
  );
};
