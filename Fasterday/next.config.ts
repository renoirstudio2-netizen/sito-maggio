import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    /*
     * Senza questo, ogni ritorno su una schermata già vista la ricostruisce da
     * zero sul server: è la ragione principale della navigazione lenta.
     * Con la cache del router, avanti/indietro e ritorni sono istantanei.
     */
    staleTimes: { dynamic: 30, static: 180 },
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/**',
      },
    ],
  },
}

export default nextConfig
