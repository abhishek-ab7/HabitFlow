import type { NextConfig } from "next";
import { codecovNextJSWebpackPlugin } from "@codecov/nextjs-webpack-plugin";

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: [
    '@habitflow/core',
    '@habitflow/ai-contracts',
    '@habitflow/storage',
    '@habitflow/sync-engine',
    '@habitflow/controllers',
    '@habitflow/ui-tokens',
  ],
  // ⚡ PERFORMANCE OPTIMIZATIONS
  experimental: {
    // Optimize package imports to reduce bundle size
    optimizePackageImports: [
      'lucide-react',
      'framer-motion',
      'date-fns',
      'recharts',
      '@dnd-kit/core',
      '@dnd-kit/sortable',
      '@dnd-kit/utilities',
      '@radix-ui/react-dialog',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-popover',
      '@radix-ui/react-select',
      '@radix-ui/react-tabs',
      '@radix-ui/react-tooltip',
      'sonner',
    ],
  },
  
  compiler: {
    // Remove console.log in production for better performance
    removeConsole: process.env.NODE_ENV === 'production' ? {
      exclude: ['error', 'warn'],
    } : false,
  },

  // Ensure static files are served correctly
  async headers() {
    return [
      {
          source: '/manifest.json',
          headers: [
            {
              key: 'Content-Type',
              value: 'application/manifest+json',
            },
            {
              key: 'Cache-Control',
              value: 'public, max-age=0, must-revalidate',
            },
          ],
      },
      {
          source: '/sw.js',
          headers: [
            {
              key: 'Content-Type',
              value: 'application/javascript',
            },
            {
              key: 'Cache-Control',
              value: 'public, max-age=0, must-revalidate',
            },
            {
              key: 'Service-Worker-Allowed',
              value: '/',
            },
          ],
      },
    ];
  },

  webpack: (config, options) => {
    config.plugins.push(
      codecovNextJSWebpackPlugin({
        enableBundleAnalysis: process.env.CODECOV_TOKEN !== undefined,
        bundleName: "habit-flow",
        uploadToken: process.env.CODECOV_TOKEN,
        webpack: options.webpack,
      })
    );

    if (process.env.INSTRUMENT_COVERAGE === 'true' && !options.isServer) {
      config.module.rules.push({
        test: /\.(js|jsx|ts|tsx)$/,
        include: /src/,
        exclude: /node_modules/,
        use: [
          {
            loader: require.resolve('./scripts/istanbul-loader.js'),
          },
        ],
      });
    }

    return config;
  },
};

export default nextConfig;

