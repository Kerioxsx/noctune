export type Source = 'demo' | 'local' | 'spotify' | 'soundcloud' | 'apple' | 'discover' | 'youtube';
export type ProviderId = 'spotify' | 'soundcloud' | 'apple';

export interface LibraryTrack {
  id: string;
  /** Spotify refused to play it this session; its official video plays instead */
  spotifyFailed?: boolean;
  source: Source;
  title: string;
  artist: string;
  album: string;
  albumId?: string;
  albumArtist?: string;
  number?: number;
  disc?: number;
  year?: number;
  duration?: number;
  artwork?: string;
  audioUrl?: string;
  videoUrl?: string;
  /** Official video on YouTube, linked by the user. Played with YouTube's own embedded player. */
  youtubeId?: string;
  lyricsUrl?: string;
  embeddedLyrics?: string;
  providerUri?: string;
  path?: string;
  isVideo?: boolean;
  available: boolean;
}

export interface LibraryAlbum {
  id: string;
  source: Source;
  title: string;
  artist: string;
  year?: number;
  artwork?: string;
  trackIds: string[];
  providerUri?: string;
}

export interface LibraryIndex {
  tracks: LibraryTrack[];
  albums: LibraryAlbum[];
  scannedAt: number;
  folders: string[];
  files: string[];
}

export interface ScanReport {
  scanned: number;
  added: number;
  unsupported: number;
  failed: { file: string; reason: string }[];
}

export interface ProviderStatus {
  id: ProviderId;
  name: string;
  connected: boolean;
  configured: boolean;
  secureStorage: boolean;
  needs: string[];
  capabilities: string[];
  limitations: string[];
  redirectUri?: string;
}

export interface ProviderLibrary {
  tracks: LibraryTrack[];
  albums: LibraryAlbum[];
  playlists: { id: string; title: string; description: string; artwork?: string; providerUri?: string; trackIds: string[]; total?: number }[];
}

export interface RemoteState {
  active: boolean;
  playing: boolean;
  positionMs: number;
  durationMs: number;
  uri?: string;
  device?: string;
  volume?: number;
  supportsVolume?: boolean;
}

export type PlaylistCover =
  | { kind: 'auto' }
  | { kind: 'image'; url: string }
  | { kind: 'track'; trackId: string }
  | { kind: 'collage'; url: string };

export interface PlaylistEntry {
  key: string;
  trackId: string;
  addedBy?: string;
  addedAt: number;
  /** Snapshot so an unavailable track still shows what it was. */
  title: string;
  artist: string;
}

export interface Playlist {
  id: string;
  title: string;
  description: string;
  cover: PlaylistCover;
  entries: PlaylistEntry[];
  createdAt: number;
  updatedAt: number;
  /** Set when imported from a provider; read-only mirror. */
  providerId?: string;
  /** imported from this YouTube playlist (re-importing the link updates it) */
  youtubeList?: string;
  /** song count reported by the provider before the songs are loaded */
  total?: number;
  shared?: { role: 'owner' | 'editor' | 'listener'; members: { name: string; role: 'owner' | 'editor' | 'listener' }[] };
  history?: { at: number; by: string; action: string }[];
}

export type UpdateState =
  | { status: 'idle' | 'checking' | 'none' }
  | { status: 'available'; version: string; manual: boolean }
  | { status: 'downloading'; version: string; percent: number }
  | { status: 'ready'; version: string; manual: boolean; file?: string }
  | { status: 'error'; message: string };

export interface ScreenSettings {
  /** which screen the app (library, player, video) is on; the built-in main display counts as the top one */
  main: 'top' | 'bottom';
  /** show the controls-and-lyrics page on the other screen */
  companion: boolean;
}

export interface BridgeAPI {
  platform: string;
  /** Two-screen handhelds only: where Noctune shows. Set by the phone build when it finds a second display. */
  screens?: { get(): ScreenSettings; set(v: ScreenSettings): Promise<void> };
  version: string;
  library: {
    get(): Promise<LibraryIndex>;
    addFolder(): Promise<{ index: LibraryIndex; report: ScanReport } | null>;
    addFiles(): Promise<{ index: LibraryIndex; report: ScanReport } | null>;
    removeFolder(path: string): Promise<LibraryIndex>;
    rescan(): Promise<{ index: LibraryIndex; report: ScanReport }>;
    setOverride(trackId: string, values: Partial<LibraryTrack>): Promise<void>;
    onProgress(cb: (done: number, total: number) => void): () => void;
    /** first launch: add the system Music folder if it has music */
    autoDetect(): Promise<{ index: LibraryIndex; report: ScanReport; folders: string[] } | null>;
  };
  pickImage(): Promise<string | null>;
  pickLyrics(): Promise<{ name: string; text: string } | null>;
  pickVideo(): Promise<string | null>;
  saveDataUrl(name: string, dataUrl: string): Promise<string>;
  exportFile(name: string, text: string): Promise<boolean>;
  importFile(): Promise<string | null>;
  store: { get<T>(key: string, fallback: T): Promise<T>; set(key: string, value: unknown): Promise<void> };
  providers: {
    status(): Promise<ProviderStatus[]>;
    configure(id: ProviderId, values: Record<string, string>): Promise<void>;
    connect(id: ProviderId): Promise<void>;
    disconnect(id: ProviderId): Promise<void>;
    library(id: ProviderId): Promise<ProviderLibrary>;
    playlistTracks(id: string): Promise<LibraryTrack[]>;
    remote(cmd: unknown): Promise<RemoteState | null>;
  };
  lyrics: { lookup(q: { title: string; artist: string; album?: string; duration?: number }): Promise<string | null>; forLength(q: { title: string; artist: string; album?: string; duration?: number }, length: number): Promise<string | null> };
  /** official music video on YouTube, found through MusicBrainz; returns the video id */
  discover: {
    similar(seeds: string[], known: string[], limit?: number): Promise<FoundSong[]>;
    releases(artists: string[]): Promise<Release[]>;
    releaseSongs(key: string): Promise<FoundSong[]>;
  };
  youtube: { playlist(input: string): Promise<{ id: string; title: string; videos: { id: string; title: string; channel: string; duration: number }[] }>; status(): Promise<boolean>; signIn(): Promise<boolean>; signOut(): Promise<void> };
  video: { lookup(q: { title: string; artist: string; album?: string; duration?: number }): Promise<string | null> };
  window: { toggleFullscreen(): Promise<boolean>; isFullscreen(): Promise<boolean>; onFullscreen(cb: (v: boolean) => void): () => void };
  openExternal(url: string): Promise<void>;
  /** system notification while Noctune is in the background */
  systemNotify(title: string, body: string): Promise<void>;
  clearCache(): Promise<void>;
  /** in-app updates from GitHub Releases */
  updates: {
    state(): Promise<UpdateState>;
    check(): Promise<UpdateState>;
    download(): Promise<void>;
    install(): Promise<void>;
    onState(cb: (s: UpdateState) => void): () => void;
  };
  /** erase every file Noctune stored and restart */
  deleteAllData(): Promise<void>;
}

/** A song found by discovery (not in the library); plays through its official video. */
export interface FoundSong { key: string; title: string; artist: string; album: string; duration: number; artwork?: string }
export interface Release { key: string; artist: string; title: string; date: string; type: string; artwork?: string }
