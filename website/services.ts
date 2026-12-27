declare const __SERVICES__: { analytics: string; rooms: string; github: boolean }
export const service =
  typeof __SERVICES__ === 'undefined' ? { analytics: '', rooms: '', github: false } : __SERVICES__
export const loopback = () => ['localhost', '127.0.0.1'].includes(location.hostname)
export const roomHost = () => (loopback() ? 'http://127.0.0.1:8787' : service.rooms)
