import { bridge } from './bridge';

export const BUG_EMAIL = 'keiroxms@gmail.com';
/** An email to the developer with the app version and system filled in. */
export function bugReportUrl(error?: string) {
  const body = `What happened?${error ? `\n(The app said: ${error})` : ''}\n\n\nWhat did you expect?\n\n\nSteps to make it happen again:\n1. \n\n---\nNoctune ${bridge.version} · ${bridge.platform} · ${navigator.userAgent.match(/(Windows NT [\d.]+|Mac OS X [\d_]+|Linux [\w]+)/)?.[0] ?? ''}`;
  return `mailto:${BUG_EMAIL}?subject=${encodeURIComponent(`Noctune ${bridge.version} bug`)}&body=${encodeURIComponent(body)}`;
}
