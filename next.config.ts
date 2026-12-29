import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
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
