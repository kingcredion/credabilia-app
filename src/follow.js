// Turning the bell on also asks for notification permission where this device can get pushes. What to tell the member afterwards, if anything.
export async function readyForPush(service) {
  let status;
  try { status = await service.pushSubscriptionStatus(); } catch { status = null; }
  if (status?.subscribed) return '';
  if (status?.supported && !status.blocked) {
    try { await service.enableNotifications(); return ''; }
    catch { return 'Allow notifications for Credabilia to get these on this device.'; }
  }
  if (status?.blocked) return 'Notifications are switched off for Credabilia on this device. Turn them on in your settings to get these.';
  return 'You will get these on your phone when you use the Credabilia app with notifications on.';
}
