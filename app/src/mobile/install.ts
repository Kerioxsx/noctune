import { Capacitor } from '@capacitor/core';
import { StatusBar } from '@capacitor/status-bar';
import { Browser } from '@capacitor/browser';
import { bridge } from '../lib/bridge';
import { nativeLookups } from './lookups';
import { nativeLibrary, clearLocalFiles } from './library';
import { mobileVersion } from './version';
import { startSecondScreen } from './secondScreen';

/** Turn the browser bridge into the phone bridge: own library, and lookups that run on the phone. */
export async function installMobile() {
  bridge.platform = Capacitor.getPlatform();
  bridge.version = mobileVersion;
  bridge.library = nativeLibrary;
  bridge.lyrics = nativeLookups.lyrics;
  bridge.discover = nativeLookups.discover;
  bridge.video = nativeLookups.video;
  bridge.youtube = { ...bridge.youtube, playlist: nativeLookups.youtubePlaylist };
  const wipe = bridge.deleteAllData;
  bridge.deleteAllData = async () => {
    await clearLocalFiles().catch(() => undefined);
    return wipe();
  };
  bridge.openExternal = async (url) => {
    if (/^https:\/\//.test(url)) await Browser.open({ url });
    else if (/^mailto:/.test(url)) window.location.href = url;
  };
  document.documentElement.classList.add('mobile');
  if (Capacitor.isNativePlatform()) await StatusBar.hide().catch(() => undefined);
  // two-screen handhelds get a companion page on the second screen
  if (Capacitor.getPlatform() === 'android') void startSecondScreen();
}
