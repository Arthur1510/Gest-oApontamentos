import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_USE_MOCK_DATA: 'true',
  },
  serverExternalPackages: ['pdf-parse', 'pdfjs-dist', 'sharp'],
  async rewrites() {
    return [
      {
        source: '/rsc',
        destination: '/arcis',
      },
    ];
  },
};

export default nextConfig;
