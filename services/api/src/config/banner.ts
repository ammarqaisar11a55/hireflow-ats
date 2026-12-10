import { networkInterfaces } from 'node:os';

/** IPv4 addresses other devices on the same network can reach this machine on (Wi-Fi, Ethernet). */
export function lanAddresses(): string[] {
  const found: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const addr of list ?? []) {
      if (addr.family === 'IPv4' && !addr.internal && !addr.address.startsWith('169.254.')) found.push(addr.address);
    }
  }
  return [...new Set(found)];
}

/**
 * The startup banner. Printed with console.log rather than the logger so it shows whatever LOG_LEVEL is,
 * the same way Vite prints its own Local and Network lines.
 */
export function printStartupBanner(port: number, mail: string): void {
  const lan = lanAddresses();
  const lines = [
    '',
    '  HireFlow API is running',
    '',
    `  Local:    http://localhost:${port}/api/v1`,
    ...(lan.length
      ? lan.map((ip) => `  Network:  http://${ip}:${port}/api/v1`)
      : ['  Network:  not connected to a network']),
    `  Docs:     http://localhost:${port}/api/v1/docs`,
    `  Mail:     ${mail}`,
    '',
  ];
  if (lan.length) {
    lines.push(`  Android app on a phone (same Wi-Fi): Sign in > Server > ${lan[0]}:${port}`, '');
  }
  // eslint-disable-next-line no-console -- the banner is meant for the terminal, at any LOG_LEVEL
  console.log(lines.join('\n'));
}
