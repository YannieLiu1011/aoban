import os from 'node:os';

/** 本机在局域网里的 IP（如 192.168.1.23），开发时允许同一 Wi-Fi 下的手机访问 */
const lanIps = Object.values(os.networkInterfaces())
  .flat()
  .filter((i) => i && i.family === 'IPv4' && !i.internal)
  .map((i) => i.address);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: lanIps,
  // 关掉开发模式左下角的「N」小图标（它只在 npm run dev 时出现，部署后本来就没有）
  devIndicators: false,
};

export default nextConfig;
