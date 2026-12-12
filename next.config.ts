import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The site has always served /work/<slug>/ with a trailing slash; keep inbound URLs stable.
  trailingSlash: true,
  productionBrowserSourceMaps: false,
  async redirects() {
    return [
      // Ask Jeffrey now lives in the studio at the root.
      { source: "/ask/", destination: "/", permanent: true },
      // Legacy résumé URL from the previous site.
      { source: "/assets/resumeupdated.pdf", destination: "/files/jeffrey-adu-resume.pdf", permanent: true },
    ];
  },
};

export default nextConfig;
