/* Admin-only notification receiver. No fetch handler, cache, or student data. */
self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('push', event => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (!payload || payload.type !== 'ksol-admin-otp-health-v1') return;
  event.waitUntil(self.registration.showNotification('KSOL • OTP service alert', {
    body: 'Review the OTP service health in your admin dashboard.',
    tag: 'ksol-admin-otp-health',
    renotify: false
  }));
});
self.addEventListener('notificationclick', event => {
  if (!['ksol-admin-otp-health','ksol-admin-otp-test'].includes(event.notification.tag)) return;
  event.notification.close();
  const target = new URL('/admin/?module=students', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const existing = windows.find(client => client.url === target);
    if (existing) return existing.focus();
    return self.clients.openWindow(target);
  })());
});
