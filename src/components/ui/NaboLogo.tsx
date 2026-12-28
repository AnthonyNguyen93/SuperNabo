import React from 'react';

interface NaboLogoProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt' | 'width' | 'height'> {
  size?: number;
  showGlow?: boolean;
}

/**
 * SuperNaBo logo: lợn đất thủy tinh trong suốt, xu và biểu đồ neon trong bụng.
 * Ảnh raster đã tối ưu được nhúng trong public/logo.svg để dùng chung cho
 * header, favicon và manifest mà không làm phình bundle JavaScript.
 */
export const NaboLogo: React.FC<NaboLogoProps> = ({
  size = 40,
  showGlow = true,
  className = '',
  style,
  ...props
}) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img
    src="/logo.svg?v=neon2"
    alt="SuperNaBo glass neon piggy bank logo"
    width={size}
    height={size}
    draggable={false}
    className={`shrink-0 select-none rounded-[22%] object-cover ${showGlow ? 'drop-shadow-md' : ''} ${className}`.trim()}
    style={{ width: size, height: size, ...style }}
    {...props}
  />
);
