import { useStore, playlists } from '../store';
import { bridge } from '../lib/bridge';
import type { LibraryTrack } from '../lib/types';

/** Brackets YouTube titles carry that are not part of the song's name. */
const NOISE = /\s*[([]\s*[^)\]]*\b(official|video|vídeo|lyrics?|letra|audio|visuali[sz]er|hd|4k|mv|clip|oficial|explicit|remaster(ed)?)\b[^)\]]*[)\]]/gi;
const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** "Artist - Song (Official Video)" → artist and song, using the channel name to tell which side is which. */
export function songFromVideo(title: string, channel: string): { title: string; artist: string } {
  const ch = channel.replace(/\s*-\s*topic$/i, '').replace(/vevo$/i, '').replace(/\s*official$/i, '').trim();
  const clean = title.replace(NOISE, '').replace(/\s{2,}/g, ' ').trim();
  const parts = clean.split(/\s+[-–—|]\s+/);
  if (parts.length >= 2) {
    const [a, b] = [parts[0].trim(), parts.slice(1).join(' - ').trim()];
    const c = words(ch);
    // the side that names the channel is the artist
    if (c && words(b).includes(c) && !words(a).includes(c)) return { title: a, artist: b };
    return { title: b, artist: a };
  }
  return { title: clean || title, artist: ch || 'Unknown artist' };
}

/**
 * Import a public or unlisted YouTube playlist from its link: each video becomes a song
 * (playing in YouTube's player) and the playlist becomes a Noctune playlist. Importing
 * the same link again updates it.
 */
export async function importYouTubePlaylist(link: string): Promise<{ title: string; count: number; updated: boolean }> {
  const pl = await bridge.youtube.playlist(link);
  const st = useStore.getState();
  const tracks = { ...st.tracks };
  const saved = await bridge.store.get<Record<string, LibraryTrack>>('youtube-tracks', {}).catch(() => ({}) as Record<string, LibraryTrack>);
  const ids: string[] = [];
  for (const v of pl.videos) {
    const id = `youtube:${v.id}`;
    const { title, artist } = songFromVideo(v.title, v.channel);
    const t: LibraryTrack = {
      id,
      source: 'youtube',
      title,
      artist,
      album: pl.title,
      duration: v.duration || undefined,
      artwork: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
      youtubeId: v.id,
      available: true,
    };
    tracks[id] = { ...tracks[id], ...t };
    saved[id] = tracks[id];
    ids.push(id);
  }
  useStore.setState({ tracks });
  await bridge.store.set('youtube-tracks', saved);
  const existing = useStore.getState().playlists.find((p) => p.youtubeList === pl.id);
  if (existing) {
    playlists.update(existing.id, (p) => {
      p.title = pl.title;
      p.entries = ids.map((id, i) => ({ key: `${id}:${i}`, trackId: id, addedAt: Date.now(), title: tracks[id].title, artist: tracks[id].artist }));
    }, 'updated from YouTube');
    return { title: pl.title, count: ids.length, updated: true };
  }
  const p = playlists.create(pl.title, ids);
  playlists.update(p.id, (x) => {
    x.youtubeList = pl.id;
    x.description = 'Imported from YouTube';
  });
  return { title: pl.title, count: ids.length, updated: false };
}
