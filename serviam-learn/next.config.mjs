const common = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  distDir: process.env.NEXT_DIST_DIR || '.next', // e2e builds into .next-e2e
  async headers() {
    return [
      // everything is un-frameable ...
      { source: '/((?!belajar/konten).*)', headers: [{ key: 'X-Frame-Options', value: 'DENY' }, ...common] },
      // ... except the learning page, which only the app itself may embed (it also sets a strict CSP in the route handler)
      { source: '/belajar/konten', headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }, ...common] },
    ];
  },
  experimental: {
    middlewareClientMaxBodySize: '12mb',
    serverActions: { bodySizeLimit: '12mb' },
  }, // allow multipart overhead so server-side 10 MB validator reports clear file_size errors
};
export default nextConfig;
