const backend = process.env.HOMEMEALS_API_URL || 'http://127.0.0.1:8000';

export default {
  experimental: {
    // Leave room for multipart headers above FastAPI's 25 MiB CSV limit.
    proxyClientMaxBodySize: '26mb',
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${backend}/:path*` }];
  },
};
