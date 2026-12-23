// The phone's own library: songs picked from the phone are copied into the app's storage
// (IndexedDB) so they are still there next time. Tags and cover art are read with music-metadata.
import type { BridgeAPI, LibraryAlbum, LibraryIndex, LibraryTrack, ScanReport } from '../lib/types';

const DB = 'noctune-files';
type Row = { id: string; name: string; blob: Blob; track: Omit<LibraryTrack, 'audioUrl' | 'videoUrl'> };

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const tx = async <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open();
  return new Promise((res, rej) => {
    const req = fn(db.transaction('files', mode).objectStore('files'));
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
};

const urls = new Map<string, string>();
const urlFor = (row: Row) => {
  let u = urls.get(row.id);
  if (!u) urls.set(row.id, (u = URL.createObjectURL(row.blob)));
  return u;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const idFor = (f: File) => `local:${norm(f.name)}:${f.size}`;

function pick(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = 'audio/*,video/mp4,.mp3,.m4a,.aac,.flac,.wav,.ogg,.opus';
    input.onchange = () => resolve([...(input.files ?? [])]);
    input.addEventListener('cancel', () => resolve([]));
    input.click();
  });
}

async function readTags(f: File): Promise<Row['track']> {
  const base = f.name.replace(/\.[^.]+$/, '');
  const t: Row['track'] = { id: idFor(f), source: 'local', title: base, artist: 'Unknown artist', album: 'Unknown album', path: f.name, isVideo: f.type.startsWith('video/'), available: true };
  try {
    const { parseBlob, selectCover } = await import('music-metadata');
    const m = await parseBlob(f, { skipPostHeaders: true });
    const c = m.common;
    if (c.title) t.title = c.title;
    if (c.artist) t.artist = c.artist;
    if (c.album) t.album = c.album;
    if (c.albumArtist) t.albumArtist = c.albumArtist;
    if (c.trackNumber) t.number = c.trackNumber;
    if (c.discNumber) t.disc = c.discNumber;
    if (c.year) t.year = c.year;
    if (m.format.duration) t.duration = Math.round(m.format.duration);
    const cover = selectCover(c.picture);
    if (cover) {
      let bin = '';
      for (const b of cover.data) bin += String.fromCharCode(b);
      t.artwork = `data:${cover.format};base64,${btoa(bin)}`;
    }
  } catch {
    // no readable tags: the file name is used
  }
  return t;
}

const overridesKey = 'noctune:overrides';
const readOverrides = (): Record<string, Partial<LibraryTrack>> => {
  try {
    return JSON.parse(localStorage.getItem(overridesKey) ?? '{}');
  } catch {
    return {};
  }
};

async function buildIndex(): Promise<LibraryIndex> {
  const rows = (await tx<Row[]>('readonly', (s) => s.getAll() as IDBRequest<Row[]>)) ?? [];
  const ov = readOverrides();
  const tracks: LibraryTrack[] = rows.map((r) => ({ ...r.track, ...ov[r.id], [r.track.isVideo ? 'videoUrl' : 'audioUrl']: urlFor(r) }));
  const byAlbum = new Map<string, LibraryAlbum>();
  for (const t of tracks) {
    const artist = t.albumArtist ?? t.artist;
    const id = `local-album:${norm(t.album)}:${norm(artist)}`;
    let a = byAlbum.get(id);
    if (!a) byAlbum.set(id, (a = { id, source: 'local', title: t.album, artist, year: t.year, artwork: t.artwork, trackIds: [] }));
    a.trackIds.push(t.id);
    a.artwork ??= t.artwork;
    t.albumId = id;
  }
  for (const a of byAlbum.values()) a.trackIds.sort((x, y) => (tracks.find((t) => t.id === x)?.number ?? 0) - (tracks.find((t) => t.id === y)?.number ?? 0));
  return { tracks, albums: [...byAlbum.values()], scannedAt: Date.now(), folders: [], files: rows.map((r) => r.name) };
}

const progress = new Set<(done: number, total: number) => void>();

async function addFiles(): Promise<{ index: LibraryIndex; report: ScanReport } | null> {
  const files = await pick();
  if (!files.length) return null;
  const report: ScanReport = { scanned: files.length, added: 0, unsupported: 0, failed: [] };
  let done = 0;
  for (const f of files) {
    try {
      if (!/^(audio|video)\//.test(f.type) && !/\.(mp3|m4a|aac|flac|wav|ogg|opus|mp4)$/i.test(f.name)) {
        report.unsupported++;
      } else {
        const track = await readTags(f);
        await tx('readwrite', (s) => s.put({ id: track.id, name: f.name, blob: f, track } satisfies Row));
        report.added++;
      }
    } catch (e) {
      report.failed.push({ file: f.name, reason: e instanceof Error ? e.message : 'Could not be saved' });
    }
    progress.forEach((cb) => cb(++done, files.length));
  }
  return { index: await buildIndex(), report };
}

export const nativeLibrary: BridgeAPI['library'] = {
  get: buildIndex,
  addFiles,
  addFolder: addFiles, // a phone has no folder picker for web apps: songs are picked directly
  removeFolder: async () => buildIndex(),
  rescan: async () => ({ index: await buildIndex(), report: { scanned: 0, added: 0, unsupported: 0, failed: [] } }),
  setOverride: async (id, values) => {
    const ov = readOverrides();
    ov[id] = { ...ov[id], ...values };
    localStorage.setItem(overridesKey, JSON.stringify(ov));
  },
  onProgress: (cb) => {
    progress.add(cb);
    return () => progress.delete(cb);
  },
  autoDetect: async () => null,
};

export async function removeLocalFile(id: string) {
  await tx('readwrite', (s) => s.delete(id));
  const u = urls.get(id);
  if (u) URL.revokeObjectURL(u);
  urls.delete(id);
}
export async function clearLocalFiles() {
  await tx('readwrite', (s) => s.clear());
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls.clear();
}
