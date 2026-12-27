// Dual-screen handhelds (AYN Thor and similar): mirror what is playing to the second screen and
// take its button presses. The native side is android/.../SecondScreenPlugin.java.
import { registerPlugin } from '@capacitor/core';
import { useStore, currentTrack } from '../store';
import { controller } from '../engine/playback';
import { getLyricsFeed } from '../engine/lyricsFeed';
import { activeLine } from '../lib/lrc';
import { bridge } from '../lib/bridge';
import type { ScreenSettings } from '../lib/types';

interface SecondScreenPlugin {
  start(): Promise<{ available: boolean; onSecond: boolean }>;
  setMode(o: { main: 'top' | 'bottom'; companion: boolean; user: boolean }): Promise<{ onSecond: boolean }>;
  stop(): Promise<void>;
  push(o: { state: string }): Promise<void>;
  addListener(event: 'command', cb: (c: { cmd: string; value?: number }) => void): Promise<{ remove(): Promise<void> }>;
  addListener(event: 'screen', cb: (c: { available: boolean }) => void): Promise<{ remove(): Promise<void> }>;
  addListener(event: 'moveFailed', cb: () => void): Promise<{ remove(): Promise<void> }>;
}
const SecondScreen = registerPlugin<SecondScreenPlugin>('SecondScreen');

/** Artwork the companion page can load: its own copy of the bundled files, or an inline image. */
function artFor(src?: string): string {
  if (!src) return '';
  if (src.startsWith('data:image/') && src.length < 150_000) return src;
  if (/^(blob:|https?:)/.test(src)) return src.startsWith(location.origin + '/') ? src.slice(location.origin.length + 1) : '';
  return src.replace(/^\.?\//, '');
}

function snapshot() {
  const s = useStore.getState();
  const t = currentTrack(s);
  const feed = getLyricsFeed();
  const time = controller.time();
  let lines: string[] = [];
  if (t && feed.trackId === t.id && feed.lyrics?.synced) {
    const off = s.settings.lyrics.offsets[t.id] ?? 0;
    const i = activeLine(feed.lyrics.lines, time - off);
    lines = [feed.lyrics.lines[i - 1]?.text ?? '', feed.lyrics.lines[i]?.text ?? '', feed.lyrics.lines[i + 1]?.text ?? ''];
  } else if (t && feed.trackId === t.id && feed.lyrics && !feed.lyrics.synced) {
    lines = ['', 'Lyrics without timing', ''];
  }
  return {
    title: t?.title ?? '',
    artist: t?.artist ?? '',
    art: artFor(t?.artwork),
    playing: s.playing,
    time,
    duration: controller.duration() || t?.duration || 0,
    shuffle: s.shuffle,
    lines,
    index: s.index,
    next: s.queue.slice(s.index + 1, s.index + 7).map((id, k) => ({ i: s.index + 1 + k, title: s.tracks[id]?.title ?? '', artist: s.tracks[id]?.artist ?? '' })),
  };
}

export async function startSecondScreen() {
  let available = false;
  let last = '';
  let cur: ScreenSettings = { main: 'top', companion: true };
  try {
    await SecondScreen.addListener('command', (c) => {
      switch (c.cmd) {
        case 'toggle': controller.toggle(); break;
        case 'next': controller.next(true); break;
        case 'prev': controller.prev(); break;
        case 'shuffle': controller.cycleShuffle(); break;
        case 'swap': void bridge.screens?.set({ ...cur, main: cur.main === 'top' ? 'bottom' : 'top' }); break;
        case 'seek': if (typeof c.value === 'number' && isFinite(c.value)) controller.seek(c.value); break;
        case 'jump': if (typeof c.value === 'number' && isFinite(c.value)) controller.jump(Math.round(c.value)); break;
      }
    });
    await SecondScreen.addListener('moveFailed', () => useStore.getState().notify('Android would not open Noctune on the other screen, so it stays here.', 'error'));
    await SecondScreen.addListener('screen', (c) => {
      available = c.available;
      last = ''; // a screen that just appeared needs the current state again
    });
    const info = await SecondScreen.start();
    if (!info.available && !info.onSecond) return; // one screen only: nothing to do
    // older versions saved one word: both, top or bottom
    const old = await bridge.store.get<string>('screens', '');
    const saved = await bridge.store.get<ScreenSettings | null>('screens2', null);
    cur = saved ?? { main: old === 'bottom' ? 'bottom' : 'top', companion: old !== 'top' && old !== 'bottom' };
    bridge.screens = {
      get: () => cur,
      set: async (v) => {
        cur = v;
        last = '';
        await bridge.store.set('screens2', v);
        await SecondScreen.setMode({ ...v, user: true });
      },
    };
    await SecondScreen.setMode({ ...cur, user: false });
  } catch {
    return; // not an Android build with the plugin (for example a browser): nothing to do
  }
  window.setInterval(() => {
    if (!available || !cur.companion || document.hidden) return;
    const state = JSON.stringify(snapshot());
    if (state === last) return;
    last = state;
    void SecondScreen.push({ state }).catch(() => undefined);
  }, 400);
}
