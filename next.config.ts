import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `next dev` kullanıcının AGENTS.md dosyasına otomatik blok eklemesin.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
