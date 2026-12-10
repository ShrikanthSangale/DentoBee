const apiOrigin = process.env.DENTOBEE_API_ORIGIN?.trim();
const rewrites = [
  { source: '/login', destination: '/index.html' },
  { source: '/register', destination: '/index.html' },
  { source: '/invite', destination: '/index.html' },
  { source: '/forgot-password', destination: '/index.html' },
  { source: '/reset-password', destination: '/index.html' },
  { source: '/workspace', destination: '/index.html' },
];

if (apiOrigin) {
  const origin = new URL(apiOrigin);
  if (origin.protocol !== 'https:' || origin.username || origin.password ||
      origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('DENTOBEE_API_ORIGIN must be an HTTPS origin without a path or credentials.');
  }
  rewrites.unshift({ source: '/api/:path*', destination: origin.origin + '/api/:path*' });
}

export const config = { rewrites };
