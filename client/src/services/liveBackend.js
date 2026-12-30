import { io } from 'socket.io-client';

export const isDemo = false;
export const adapter = undefined; // axios uses its normal network adapter
export const openSocket = (token) => io({ auth: { token }, transports: ['websocket', 'polling'] });
export async function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const DemoBar = null; // only the browser demo shows one
