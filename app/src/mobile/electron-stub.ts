// The shared lookup code imports Electron for its desktop-only parts (sign-in windows, sessions).
// None of that runs on a phone; these empty stand-ins let the same file be bundled for it.
import { mobileVersion } from './version';

export const app = { getVersion: () => mobileVersion };
export const BrowserWindow = class {};
export const session = {};
export const shell = {};
export type WebContents = never;
