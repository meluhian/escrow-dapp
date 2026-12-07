/** @type {import('next').NextConfig} */
const nextConfig = {
  // Monorepo-style layout: root and frontend both have lockfiles.
  outputFileTracingRoot: __dirname,
};

module.exports = nextConfig;
