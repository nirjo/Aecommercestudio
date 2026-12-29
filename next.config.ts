import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: '/assets/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      { source: '/', destination: '/index.html' },
      { source: '/product', destination: '/product/index.html' },
      { source: '/product/', destination: '/product/index.html' },
      { source: '/wishlist', destination: '/wishlist/index.html' },
      { source: '/wishlist/', destination: '/wishlist/index.html' },
      { source: '/account', destination: '/account/index.html' },
      { source: '/account/', destination: '/account/index.html' },
      { source: '/orders', destination: '/orders/index.html' },
      { source: '/orders/', destination: '/orders/index.html' },
    ];
  },
};

export default nextConfig;
