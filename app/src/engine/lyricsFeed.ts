import type { Lyrics } from '../lib/lrc';

/** The lyrics of the song on screen, shared with the dual-screen companion. */
let current: { trackId: string; lyrics: Lyrics | null } = { trackId: '', lyrics: null };
export const setLyricsFeed = (trackId: string, lyrics: Lyrics | null) => {
  current = { trackId, lyrics };
};
export const getLyricsFeed = () => current;
