import type { NextConfig } from 'next';
const config: NextConfig = { distDir: process.env.TINDEARN_DIST_DIR || '.next', typescript: { tsconfigPath: process.env.TINDEARN_TEST_TSCONFIG || 'tsconfig.json' }, poweredByHeader: false, serverExternalPackages: ['@prisma/client', 'bcryptjs'], async headers() { return [{source:'/(.*)',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'same-origin'},{key:'X-Frame-Options',value:'DENY'},{key:'Permissions-Policy',value:'geolocation=(self), camera=(), microphone=()'}]}]; } };
export default config;
