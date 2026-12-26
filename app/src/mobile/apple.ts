// Apple Music playlists on a phone, without an Apple developer account: the share link of a public
// playlist lists its songs on a public web page. Each song is matched to its official video on YouTube,
// so the playlist plays like any other imported playlist. Apple's own audio is protected and cannot be played here.
import { searchOfficialVideo } from '../../electron/youtube';

interface Song {
  title: string;
  artist: string;
  duration: number;
}

export const isApplePlaylistLink = (input: string) => /^https?:\/\/(?:embed\.)?music\.apple\.com\/[^\s]*playlist\/[^\s]*pl\.[\w-]+/i.test(input.trim());

function songsFrom(data: unknown): Song[] {
  const out: Song[] = [];
  const seen = new Set<string>();
  const walk = (o: unknown) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') {
      const r = o as Record<string, unknown>;
      const cd = r.contentDescriptor as { kind?: string; identifiers?: { storeAdamID?: string } } | undefined;
      if (cd?.kind === 'song' && typeof r.title === 'string' && typeof r.artistName === 'string') {
        const key = cd.identifiers?.storeAdamID ?? `${r.artistName}-${r.title}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ title: r.title, artist: r.artistName, duration: typeof r.duration === 'number' ? Math.round(r.duration / 1000) : 0 });
        }
      } else Object.values(r).forEach(walk);
    }
  };
  walk(data);
  return out;
}

export async function readApplePlaylist(input: string): Promise<{ id: string; title: string; videos: { id: string; title: string; channel: string; duration: number }[] }> {
  const link = input.trim();
  const plId = /(pl\.[\w-]+)/i.exec(link)?.[1];
  if (!plId || !isApplePlaylistLink(link)) throw new Error('That does not look like an Apple Music playlist link. Open the playlist in Apple Music, Share, Copy Link.');
  const res = await fetch(link.replace('embed.music.apple.com', 'music.apple.com'), { headers: { 'Accept-Language': 'en-US,en;q=0.8' } });
  if (!res.ok) throw new Error(`Apple Music did not open that link (${res.status}). Only public playlists can be imported.`);
  const html = await res.text();
  const json = /<script type="application\/json" id="serialized-server-data">([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!json) throw new Error('Apple Music’s page looked different than expected, so this playlist could not be read.');
  let songs: Song[];
  try {
    songs = songsFrom(JSON.parse(json));
  } catch {
    throw new Error('Apple Music’s page could not be read.');
  }
  if (!songs.length) throw new Error('No songs were found. Only public playlists can be imported.');
  songs = songs.slice(0, 200);
  const title = (/<meta property="og:title" content="([^"]*)"/.exec(html)?.[1] ?? 'Apple Music playlist').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/ on Apple Music$/i, '').trim();
  // find each song's official video, four at a time
  const found: ({ id: string; title: string; channel: string; duration: number } | null)[] = new Array(songs.length).fill(null);
  let i = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (i < songs.length) {
        const k = i++;
        const s = songs[k];
        const id = await searchOfficialVideo({ title: s.title, artist: s.artist, duration: s.duration || undefined }).catch(() => null);
        if (id) found[k] = { id, title: `${s.artist} - ${s.title}`, channel: s.artist, duration: s.duration };
      }
    }),
  );
  const videos = found.filter((v): v is NonNullable<typeof v> => !!v);
  if (!videos.length) throw new Error('None of the songs could be matched to a video. Try again in a moment.');
  return { id: `apple:${plId}`, title, videos };
}
