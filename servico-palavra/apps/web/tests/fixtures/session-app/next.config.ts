import path from "node:path";
import type { NextConfig } from "next";

export default {
  reactStrictMode: true,
  agentRules: false,
  turbopack: { root: path.resolve(__dirname, "../../..") }
} satisfies NextConfig;
