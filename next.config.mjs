/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    NEXT_PUBLIC_DATA_SANDBOX: process.env.VERCEL_ENV === 'preview' || (process.env.VERCEL_ENV !== 'production' && process.env.DATA_SANDBOX === 'true') ? 'true' : 'false',
  },
  serverExternalPackages: ['imapflow', 'mailparser'],
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
