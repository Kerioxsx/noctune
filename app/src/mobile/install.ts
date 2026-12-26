import { Capacitor } from '@capacitor/core';
import { StatusBar } from '@capacitor/status-bar';
import { Browser } from '@capacitor/browser';
import { bridge, enableNative } from '../lib/bridge';
import { nativeLookups } from './lookups';
import { nativeLibrary, clearLocalFiles } from './library';
import { mobileVersion } from './version';
import { mobileProviders } from './providers';
import { readApplePlaylist, isApplePlaylistLink } from './apple';
import { AppLauncher } from '@capacitor/app-launcher';
import { startSecondScreen } from './secondScreen';

/** Turn the browser bridge into the phone bridge: own library, and lookups that run on the phone. */
export async function installMobile() {
  enableNative();
  bridge.platform = Capacitor.getPlatform();
  bridge.version = mobileVersion;
  bridge.library = nativeLibrary;
  bridge.lyrics = nativeLookups.lyrics;
  bridge.discover = nativeLookups.discover;
  bridge.video = nativeLookups.video;
  bridge.providers = { ...bridge.providers, ...mobileProviders };
  // one box imports a YouTube playlist link or a public Apple Music playlist link
  bridge.youtube = { ...bridge.youtube, playlist: (input) => (isApplePlaylistLink(input) ? readApplePlaylist(input) : nativeLookups.youtubePlaylist(input)) };
  const wipe = bridge.deleteAllData;
  bridge.deleteAllData = async () => {
    await clearLocalFiles().catch(() => undefined);
    return wipe();
  };
  bridge.openExternal = async (url) => {
    if (/^https:\/\//.test(url)) await Browser.open({ url });
    else if (/^mailto:/.test(url)) window.location.href = url;
    else if (url === 'spotify:' || /^spotify:(track|album|playlist|artist):[\w]+$/.test(url)) await AppLauncher.openUrl({ url }).catch(() => undefined); // wakes the Spotify app
  };
  document.documentElement.classList.add('mobile');
  if (Capacitor.isNativePlatform()) await StatusBar.hide().catch(() => undefined);
  // two-screen handhelds get a companion page on the second screen
  if (Capacitor.getPlatform() === 'android') void startSecondScreen();
}
