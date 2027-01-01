import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Decidir sobre atualizações fica com o mantenedor: sem lembretes nem bloco no AGENTS.md.
  experimental: {
    agentUpgrade: false,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'www.camara.leg.br',
      },
      {
        protocol: 'https',
        hostname: 'ui-avatars.com',
      },
    ],
  },
};

export default nextConfig;
