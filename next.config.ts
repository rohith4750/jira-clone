import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  serverExternalPackages: ["nodemailer"],
  // PyRepo is switched off: its pages lead to the project's board. Remove this to open them again.
  redirects: async () => [
    { source: "/repos", destination: "/projects", permanent: false },
    { source: "/repos/:key/:path*", destination: "/projects/:key/board", permanent: false },
  ],
  images: {
    unoptimized: true,
  },
  experimental: {
    optimizePackageImports: [
      "@mui/material",
      "@mui/icons-material",
      "@mui/x-date-pickers",
      "lucide-react",
      "recharts",
      "date-fns",
      "@dnd-kit/core",
      "@dnd-kit/sortable",
    ],
    serverActions: {
      bodySizeLimit: "12mb",
    },
  },
};

export default nextConfig;
