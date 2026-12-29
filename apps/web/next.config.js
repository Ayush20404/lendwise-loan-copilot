/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep production builds from replacing the `.next` directory used by `next dev`.
  distDir: process.env.NODE_ENV === "production" ? ".next-prod" : ".next",
  async headers() {
    const headers = [
      { key: "Content-Security-Policy", value: [
        "default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'",
        "form-action 'self'", "img-src 'self' data: blob:", "font-src 'self' https://fonts.gstatic.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        process.env.NODE_ENV === "production" ? "script-src 'self' 'unsafe-inline'" : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
        process.env.NODE_ENV === "production" ? "connect-src 'self'" : "connect-src 'self' ws: wss:"
      ].join("; ") },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "X-DNS-Prefetch-Control", value: "off" }
    ];
    if (process.env.AUTH_COOKIE_SECURE === "true") {
      headers.push({ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" });
    }
    return [{ source: "/:path*", headers }];
  },
};

module.exports = nextConfig;
