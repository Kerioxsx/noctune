// On a phone the lyrics, video and discovery lookups run inside the app itself. They are the same
// modules the desktop app runs in its main process, with network requests sent through the phone's
// native HTTP layer (Capacitor patches fetch), so websites' CORS rules do not apply.
import { findLyrics, findLyricsForLength, findOfficialVideo, type SongQuery } from '../../electron/lookups';
import * as discover from '../../electron/discover';
import * as youtube from '../../electron/youtube';
import type { BridgeAPI } from '../lib/types';

const songQuery = (q: unknown): SongQuery | null => {
  const o = q as Partial<SongQuery>;
  if (!o || typeof o.title !== 'string' || typeof o.artist !== 'string' || !o.title.trim() || !o.artist.trim() || o.artist === 'Unknown artist') return null;
  return { title: o.title.slice(0, 200), artist: o.artist.slice(0, 200), album: typeof o.album === 'string' ? o.album.slice(0, 200) : undefined, duration: typeof o.duration === 'number' ? o.duration : undefined };
};
const names = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length < 300).slice(0, max) : []);

export const nativeLookups: Pick<BridgeAPI, 'lyrics' | 'discover' | 'video'> & { youtubePlaylist: BridgeAPI['youtube']['playlist'] } = {
  lyrics: {
    lookup: async (q) => {
      const sq = songQuery(q);
      return sq ? findLyrics(sq) : null;
    },
    forLength: async (q, len) => {
      const sq = songQuery(q);
      const n = Number(len);
      return sq && n > 10 && n < 3600 ? findLyricsForLength(sq, n) : null;
    },
  },
  discover: {
    similar: (seeds, known, limit) => discover.similarSongs(names(seeds, 10), names(known, 20000), Math.min(100, Math.max(1, Number(limit) || 40))),
    releases: (artists) => discover.newReleases(names(artists, 15)),
    releaseSongs: (key) => (typeof key === 'string' ? discover.releaseSongs(key) : Promise.resolve([])),
  },
  video: {
    lookup: async (q) => {
      const sq = songQuery(q);
      return sq ? findOfficialVideo(sq) : null;
    },
  },
  youtubePlaylist: (input) => (typeof input === 'string' && input.length < 2000 ? youtube.readPlaylist(input) : Promise.reject(new Error('Paste a playlist link.'))),
};
