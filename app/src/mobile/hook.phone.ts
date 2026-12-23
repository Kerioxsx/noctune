import { installMobile } from './install';

export const ready: Promise<void> = installMobile().catch(() => undefined);
