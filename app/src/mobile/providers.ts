// Spotify on a phone. The same documented Web API the desktop app uses: sign in on Spotify's own page
// (OAuth with PKCE, no password and no client secret), import saved albums and playlists, and play by
// controlling the Spotify app on this phone (Spotify Connect), which needs Premium. The sign-in comes
// back to Noctune through the app link app.noctune.player://callback.
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import type { LibraryAlbum, LibraryTrack, ProviderId, ProviderLibrary, ProviderStatus, RemoteState } from '../lib/types';

export const REDIRECT_URI = 'app.noctune.player://callback';
const SCOPES = 'user-library-read playlist-read-private playlist-read-collaborative user-read-playback-state user-modify-playback-state user-read-currently-playing';

// ---- storage (this app's private storage; "Delete all data" in Settings clears it)
const SECRET = 'noctune:secret:';
const read = <T,>(k: string): T | null => {
  try {
    const v = localStorage.getItem(SECRET + k);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
};
const write = (k: string, v: unknown) => {
  try {
    if (v === null) localStorage.removeItem(SECRET + k);
    else localStorage.setItem(SECRET + k, JSON.stringify(v));
  } catch {
    /* storage unavailable */
  }
};

interface Tokens {
  access_token: string;
  refresh_token?: string;
  expires_at: number;
}
const clientId = () => read<{ clientId?: string }>('spotify.config')?.clientId;

// ---- PKCE
const b64url = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));

async function signIn(authorizeUrl: string, params: Record<string, string>): Promise<{ code: string; verifier: string }> {
  const verifier = random(48);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = random(16);
  const url = new URL(authorizeUrl);
  for (const [k, v] of Object.entries({ ...params, response_type: 'code', redirect_uri: REDIRECT_URI, code_challenge_method: 'S256', code_challenge: challenge, state })) url.searchParams.set(k, v);
  const cleanup: (() => void)[] = [];
  try {
    const code = await new Promise<string>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Sign-in timed out. Try connecting again.')), 5 * 60_000);
      cleanup.push(() => clearTimeout(timer));
      void App.addListener('appUrlOpen', ({ url: back }) => {
        if (!back.startsWith(REDIRECT_URI)) return;
        const q = new URL(back).searchParams;
        if (q.get('state') !== state) return; // an old or stray link: keep waiting for this sign-in
        const err = q.get('error');
        const c = q.get('code');
        if (err) reject(new Error(err === 'access_denied' ? 'Access was declined.' : `The service refused the sign-in (${err}).`));
        else if (c) resolve(c);
      }).then((h) => cleanup.push(() => void h.remove()));
      // the browser tab was closed without finishing: give a late redirect a moment, then stop waiting
      void Browser.addListener('browserFinished', () => {
        window.setTimeout(() => reject(new Error('Sign-in was cancelled.')), 2500);
      }).then((h) => cleanup.push(() => void h.remove()));
      void Browser.open({ url: url.toString() }).catch((e) => reject(e as Error));
    });
    return { code, verifier };
  } finally {
    cleanup.forEach((f) => f());
    void Browser.close().catch(() => undefined);
  }
}

async function tokenRequest(body: Record<string, string>): Promise<Tokens> {
  const res = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: new URLSearchParams(body) });
  if (!res.ok) throw new Error(`Token request was refused (${res.status}). Check the Client ID and that ${REDIRECT_URI} is a redirect URI of your Spotify app.`);
  const j = (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number };
  return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in - 60) * 1000 };
}
const saveTokens = (t: Tokens) => write('spotify.tokens', { ...t, refresh_token: t.refresh_token ?? read<Tokens>('spotify.tokens')?.refresh_token });

async function token(): Promise<string> {
  const t = read<Tokens>('spotify.tokens');
  if (!t) throw new Error('Spotify is not connected.');
  if (Date.now() < t.expires_at) return t.access_token;
  const id = clientId();
  if (!t.refresh_token || !id) throw new Error('Spotify sign-in expired. Reconnect in Settings → Connections.');
  try {
    const nt = await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: id });
    saveTokens(nt);
    return nt.access_token;
  } catch {
    throw new Error('Spotify sign-in expired or was revoked. Reconnect in Settings → Connections.');
  }
}

// ---- API
class SpotifyError extends Error {
  constructor(public kind: 'premium' | 'device' | 'refused' | 'playlist', message: string) {
    super(message);
  }
}

async function spotify<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`https://api.spotify.com/v1${path}`, { ...init, headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  if (res.status === 204) return undefined as T;
  if (res.status === 401) throw new Error('Spotify sign-in expired. Reconnect in Settings → Connections.');
  if (res.status === 403 || res.status === 404) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string; reason?: string } } | null;
    const reason = `${body?.error?.reason ?? ''} ${body?.error?.message ?? ''}`;
    const player = path.startsWith('/me/player');
    if (player && /PREMIUM_REQUIRED|premium/i.test(reason)) throw new SpotifyError('premium', 'Spotify only lets apps play music for Premium accounts.');
    if (player && (res.status === 404 || /NO_ACTIVE_DEVICE|device/i.test(reason))) throw new SpotifyError('device', 'No active Spotify device. Open the Spotify app on this phone, then try again.');
    if (player) throw new SpotifyError('refused', `Spotify refused to play this${body?.error?.message ? ` (${body.error.message})` : ''}.`);
    if (path.startsWith('/playlists/')) {
      throw new SpotifyError('playlist', res.status === 404 ? 'Spotify does not let apps open playlists made by Spotify (like Discover Weekly). Save the songs to your Liked Songs or copy them into your own playlist in Spotify.' : 'Spotify only shares the songs of playlists you created or collaborate on. Copy this playlist into your own in Spotify to play it here.');
    }
    throw new SpotifyError('refused', `Spotify refused this request${body?.error?.message ? ` (${body.error.message})` : ''}.`);
  }
  if (res.status === 429) throw new Error('Spotify is rate limiting requests. Try again in a moment.');
  if (!res.ok) throw new Error(`Spotify request failed (${res.status}).`);
  const text = await res.text();
  try {
    return (text ? JSON.parse(text) : undefined) as T;
  } catch {
    return undefined as T;
  }
}

type SpImage = { url: string };
type SpTrack = { id: string; uri: string; name: string; duration_ms: number; track_number: number; disc_number: number; is_playable?: boolean; artists: { name: string }[]; album?: { id: string; name: string; images: SpImage[] } };

function spTrack(t: SpTrack, album?: { id: string; name: string; images: SpImage[] }): LibraryTrack {
  const al = album ?? t.album;
  return { id: `spotify:${t.id}`, source: 'spotify', title: t.name, artist: t.artists.map((a) => a.name).join(', '), album: al?.name ?? '', albumId: al ? `spotify-album:${al.id}` : undefined, number: t.track_number, disc: t.disc_number, duration: t.duration_ms / 1000, artwork: al?.images?.[0]?.url, providerUri: t.uri, available: t.is_playable !== false };
}
const nextPath = (n: string | null | undefined) => (n ? n.replace('https://api.spotify.com/v1', '') : null);

async function spotifyLibrary(): Promise<ProviderLibrary> {
  const tracks: LibraryTrack[] = [];
  const albums: LibraryAlbum[] = [];
  let next: string | null = '/me/albums?limit=50';
  let pages = 0;
  while (next && pages++ < 40) {
    const page: { items: { album: { id: string; name: string; uri: string; release_date: string; images: SpImage[]; artists: { name: string }[]; tracks: { items: SpTrack[] } } }[]; next: string | null } = await spotify(next);
    for (const { album } of page.items) {
      const ts = album.tracks.items.map((t) => spTrack(t, album));
      tracks.push(...ts);
      albums.push({ id: `spotify-album:${album.id}`, source: 'spotify', title: album.name, artist: album.artists.map((a) => a.name).join(', '), year: parseInt(album.release_date, 10) || undefined, artwork: album.images[0]?.url, trackIds: ts.map((t) => t.id), providerUri: album.uri });
    }
    next = nextPath(page.next);
  }
  const pls: ProviderLibrary['playlists'] = [];
  const liked = await spotify<{ total: number }>('/me/tracks?limit=1').catch(() => null);
  if (liked?.total) pls.push({ id: 'spotify-playlist:liked', title: 'Liked Songs', description: 'Your liked songs on Spotify', trackIds: [], total: liked.total });
  next = '/me/playlists?limit=50';
  pages = 0;
  while (next && pages++ < 40) {
    type Pl = { id: string; name: string; description: string; images: SpImage[] | null; uri: string; tracks?: { total: number }; items?: { total: number } };
    const page: { items: (Pl | null)[]; next: string | null } = await spotify(next);
    for (const p of page.items) if (p) pls.push({ id: `spotify-playlist:${p.id}`, title: p.name, description: p.description, artwork: p.images?.[0]?.url, providerUri: p.uri, trackIds: [], total: p.items?.total ?? p.tracks?.total });
    next = nextPath(page.next);
  }
  return { tracks, albums, playlists: pls };
}

async function spotifyPlaylistTracks(id: string): Promise<LibraryTrack[]> {
  const pid = id.replace('spotify-playlist:', '');
  const out: LibraryTrack[] = [];
  type Entry = { track?: SpTrack | null; item?: SpTrack | null };
  const readAll = async (first: string) => {
    let next: string | null = first;
    let pages = 0;
    while (next && pages++ < 200) {
      const page: { items: Entry[]; next: string | null } = await spotify(next);
      for (const it of page.items ?? []) {
        const t = it.item ?? it.track;
        if (t && t.id && (t as SpTrack & { type?: string }).type !== 'episode') out.push(spTrack(t));
      }
      next = nextPath(page.next);
    }
  };
  if (pid === 'liked') {
    await readAll('/me/tracks?limit=50');
    return out;
  }
  try {
    await readAll(`/playlists/${pid}/items?limit=100&additional_types=track`);
  } catch (e) {
    if (out.length) throw e;
    await readAll(`/playlists/${pid}/tracks?limit=100&additional_types=track`);
  }
  if (!out.length) await readAll(`/playlists/${pid}/tracks?limit=100&additional_types=track`).catch(() => undefined);
  return out;
}

type RemoteCmd = { op: 'play'; uris?: string[]; context?: string; offset?: number; positionMs?: number; deviceId?: string } | { op: 'pause' | 'resume' | 'state' | 'devices' } | { op: 'seek'; ms: number } | { op: 'volume'; pct: number } | { op: 'repeat'; mode: 'off' | 'context' | 'track' };

async function remote(cmd: RemoteCmd): Promise<RemoteState | null> {
  switch (cmd.op) {
    case 'play': {
      const body: Record<string, unknown> = {};
      if (cmd.context) {
        body.context_uri = cmd.context;
        if (cmd.offset !== undefined) body.offset = { position: cmd.offset };
      } else if (cmd.uris) body.uris = cmd.uris;
      if (cmd.positionMs) body.position_ms = cmd.positionMs;
      await spotify(`/me/player/play${cmd.deviceId ? `?device_id=${encodeURIComponent(cmd.deviceId)}` : ''}`, { method: 'PUT', body: JSON.stringify(body) });
      return null;
    }
    case 'devices': {
      const d = await spotify<{ devices: { id: string; name: string; is_active: boolean; is_restricted: boolean }[] }>('/me/player/devices');
      return (d?.devices ?? []).filter((x) => !x.is_restricted) as unknown as RemoteState;
    }
    case 'resume':
      await spotify('/me/player/play', { method: 'PUT' });
      return null;
    case 'pause':
      await spotify('/me/player/pause', { method: 'PUT' });
      return null;
    case 'seek':
      await spotify(`/me/player/seek?position_ms=${Math.max(0, Math.round(cmd.ms))}`, { method: 'PUT' });
      return null;
    case 'volume':
      await spotify(`/me/player/volume?volume_percent=${Math.round(Math.max(0, Math.min(100, cmd.pct)))}`, { method: 'PUT' });
      return null;
    case 'repeat':
      await spotify(`/me/player/repeat?state=${cmd.mode}`, { method: 'PUT' });
      return null;
    case 'state': {
      const s = await spotify<{ is_playing: boolean; progress_ms: number; item?: { uri: string; duration_ms: number }; device?: { name: string; volume_percent: number | null; supports_volume?: boolean } } | undefined>('/me/player');
      if (!s) return { active: false, playing: false, positionMs: 0, durationMs: 0 };
      return { active: true, playing: s.is_playing, positionMs: s.progress_ms, durationMs: s.item?.duration_ms ?? 0, uri: s.item?.uri, device: s.device?.name, volume: s.device?.volume_percent ?? undefined, supportsVolume: s.device?.supports_volume !== false };
    }
  }
}

export const mobileProviders = {
  status: async (): Promise<ProviderStatus[]> => [
    {
      id: 'spotify',
      name: 'Spotify',
      connected: !!read('spotify.tokens'),
      configured: !!clientId(),
      secureStorage: true,
      needs: clientId() ? [] : ['clientId'],
      capabilities: ['Import saved albums and playlists with real cover art', 'Plays through the Spotify app on this phone, which Noctune opens for you', 'Seek, volume and repeat'],
      limitations: ['Needs Spotify Premium for playback', 'The Spotify app has to be installed on this phone', 'Spotify audio is protected, so the equalizer cannot process it'],
      redirectUri: REDIRECT_URI,
    },
  ],
  configure: async (id: ProviderId, values: Record<string, string>) => {
    if (id === 'spotify') write('spotify.config', { clientId: values.clientId?.trim() });
  },
  connect: async (id: ProviderId) => {
    if (id !== 'spotify') throw new Error('This service is not available on the phone app.');
    const cid = clientId();
    if (!cid) throw new Error('Add your Spotify app Client ID first.');
    const { code, verifier } = await signIn('https://accounts.spotify.com/authorize', { client_id: cid, scope: SCOPES });
    saveTokens(await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI, client_id: cid, code_verifier: verifier }));
  },
  disconnect: async (id: ProviderId) => write(`${id}.tokens`, null),
  library: async (id: ProviderId): Promise<ProviderLibrary> => (id === 'spotify' ? spotifyLibrary() : { tracks: [], albums: [], playlists: [] }),
  playlistTracks: async (id: string): Promise<LibraryTrack[]> => (id.startsWith('spotify-playlist:') ? spotifyPlaylistTracks(id) : []),
  remote: (cmd: unknown) => remote(cmd as RemoteCmd),
};
