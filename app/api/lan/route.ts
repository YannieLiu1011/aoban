import os from 'node:os';
import { json } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * 本机开发时用：返回电脑在局域网里的地址，电脑端的二维码改用它，
 * 同一个 Wi-Fi 下的手机扫码就能打开。线上环境不返回任何东西。
 */
export async function GET(req: Request) {
  if (process.env.NODE_ENV === 'production') return json({ urls: [] });
  const host = req.headers.get('host') ?? 'localhost:3000';
  const port = host.includes(':') ? host.split(':').pop() : '3000';
  const ips = Object.values(os.networkInterfaces())
    .flat()
    .filter((i): i is os.NetworkInterfaceInfo => Boolean(i && i.family === 'IPv4' && !i.internal))
    .map((i) => i.address)
    // 家用 Wi-Fi 常见网段排前面，虚拟网卡（如 172.x 的 Docker/WSL）排后面
    .sort((a, b) => Number(b.startsWith('192.168.')) - Number(a.startsWith('192.168.')));
  return json({ urls: ips.map((ip) => `http://${ip}:${port}`) });
}
