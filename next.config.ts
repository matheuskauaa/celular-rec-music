import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  // Allow access to remote image placeholder.
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**', // This allows any path under the hostname
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'i.ibb.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'share.deepstorage.dev',
        port: '',
        pathname: '/**',
      },
    ],
  },
  output: 'standalone',
  outputFileTracingExcludes: {
    '/**': ['./public/assets/aistudio/**', './public/audio/**'],
  },
  outputFileTracingIncludes: {
    '/': ['./public/louvores.json', './public/**/*.html'],
    '/posts': ['./public/louvores.json', './public/**/*.html', './storage/posts/**/*'],
    '/p/[slug]': ['./public/louvores.json', './storage/posts/**/*'],
    '/criar': ['./public/louvores.json', './public/**/*.html'],
    '/api/posts': ['./public/louvores.json', './storage/posts/**/*'],
    '/api/catalog': ['./public/louvores.json', './public/**/*.html'],
    '/api/catalog/backup': ['./public/louvores.json', './public/**/*.html'],
  },
  transpilePackages: ['motion'],
  webpack: (config, {dev}) => {
    // HMR is disabled in AI Studio via DISABLE_HMR env var.
    // Do not modify—file watching is disabled to prevent flickering during agent edits.
    if (dev && process.env.DISABLE_HMR === 'true') {
      config.watchOptions = {
        ignored: /.*/,
      };
    }
    return config;
  },
};

export default nextConfig;
