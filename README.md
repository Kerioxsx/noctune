# Noctune

A retro, console-style desktop music player for macOS, Windows and Linux. Albums sit in a stack of sleeves over a halftone city; pick one and a disc slides out from behind the cover, the city turns to night, and the track opens full screen with synced lyrics or its music video.

```
app/        Electron app (React renderer, Node main process)
website/    Marketing site, with the app's web build embedded as a live demo
assets/     Shared fonts and images (disc, icon)
```

## Run it

Needs Node 22.

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` opens the desktop app with hot reload. `npm run dev:web -w app` runs the same UI in a browser with the demo library only (no local files or services).

## Build installers

```bash
npm run dist -w app
```

Builds for the current OS into `app/release/`:

| OS | Formats | Install | Uninstall |
|---|---|---|---|
| macOS | `.dmg`, `.zip` (Apple silicon and Intel) | Drag Noctune to Applications | Move it to the Trash; settings are in `~/Library/Application Support/Noctune` |
| Windows | NSIS installer, portable `.exe` | Run the setup | Settings → Apps → Noctune; settings are in `%APPDATA%\Noctune` |
| Linux | AppImage, `.deb`, `.tar.gz` (x64) | `sudo apt install ./Noctune-linux.deb`, or make the AppImage executable and run it | `sudo apt remove noctune`, or delete the AppImage; settings are in `~/.config/Noctune` |

The GitHub Actions workflow in `.github/workflows/release.yml` builds all three on every push and pull request. Every push to `main` publishes them as the latest GitHub Release (tagged with the version in `app/package.json`), which the website's download buttons link to directly. macOS builds are unsigned unless the signing secrets named in the workflow are set; macOS builds are ad-hoc signed, so the first launch needs System Settings → Privacy & Security → Open Anyway; if macOS says the app is "damaged", run `xattr -cr /Applications/Noctune.app` once.

## Using it

| Action | Keyboard | Controller |
|---|---|---|
| Move through the stack | ↑ ↓ | D-pad, left stick |
| Albums / playlists / For you | ← → | D-pad |
| Select / play | Enter | A (×) |
| Back | Esc | B (○) |
| Song list (type / to search) | I | Y (△) |
| Options (add to playlist, link video, import lyrics, change background) | O | X (□) |
| Settings | , | Start |
| Play / pause, next, previous | Space, N, P | |
| Seek ±10 s | J / L (← → in the player) | |
| Shuffle: off / shuffle / magic | H | |
| Lyrics earlier / later | [ / ] | |
| Full screen | F | |

Every key can be remapped in Settings → Accessibility. Media keys work through the OS media session.

### Your music

On first launch Noctune adds your system Music folder automatically and shows what it found.

Settings → Connections → Local files: add folders or files (MP3, FLAC, WAV, AAC/M4A, OGG/Opus, MP4/WebM). Tags and embedded artwork are read; a `.lrc` with the same name becomes the track's timed lyrics, and a video with the same name becomes its music video. Files are never modified. Untagged files named like `Artist - Title.mp3` are read from their names.

For each song, Noctune finds timed lyrics on LRCLIB and the artist's official music video on YouTube (MusicBrainz as a backup; audio uploads, lyric videos, visualizers and cover-picture uploads are never used), saves both, and plays the video at the highest quality the window and connection allow. Videos whose owner keeps them on YouTube only play on YouTube's own page inside Noctune, showing just the video under the lyrics. If YouTube asks for a quick robot or cookie check, it appears right there. When a video has an intro before the song, the lyrics wait for it ([ and ] fine-tune). Songs without a music video show their cover on a spinning CD with a ring of light that moves with the music. Both lookups can be switched off in Settings.

### Shuffle, For you and new releases

- **Shuffle** (H, the player button or the library panel): your album or playlist in random order. **Magic shuffle** mixes in a song you may like after every two of yours.
- **For you** (third shelf): mixes built every day from the artists you play most, plus new songs from them. Suggestions come from Deezer's public catalogue and play as their official videos.
- **Alerts**: a pop-up with a chime when an update is ready or one of your most-played artists releases something (Settings → Settings → New release alerts).

Listening history stays on your computer.

### Services

| Service | What works | Setup |
|---|---|---|
| Spotify | Saved albums, playlists and Liked Songs with covers; songs play on Spotify so they count in your Spotify stats, with the official video silent on top (Settings → Count Spotify plays); plays inside Noctune where the system supports Widevine, otherwise on your Spotify app, which Noctune opens if none is running (Premium) | Create an app at developer.spotify.com with redirect URI `http://127.0.0.1:43821/callback`, paste its Client ID |
| SoundCloud | Likes and playlists, with EQ; preview-only or blocked tracks fall back to another copy | Register a SoundCloud app with the same redirect URI, paste Client ID and secret |
| Apple Music | Developer-token check and catalog metadata; songs play from your files, Spotify or SoundCloud | Paste a MusicKit developer token |
| YouTube | Official videos play automatically, signed out (Google blocks signing in from inside apps). Paste a Public or Unlisted playlist link to import it as a Noctune playlist; its songs play as their videos | Settings → Connections → YouTube → Import a YouTube playlist |

When a track can't play from its source (moved file, preview-only, blocked, no device), Noctune plays the same song from another source in your library and shows which one.

Sign-in happens on each service's own page in your browser. Tokens are encrypted with the OS keychain (Keychain, DPAPI, libsecret/KWallet) and never reach the renderer.

### Layout

Settings → Layout: **Move things** on the library screen or the player and drag any piece (album stack, Now playing, info panel, heading, shelf switch, clock, lyrics, controls) anywhere; arrow keys nudge it. The album stack can stand vertical or lie side by side, and the volume slider can be horizontal or pop up vertically. Reset puts everything back.

### Background and effects

Settings → Settings → Background: the halftone city or your own picture or animated GIF, with an optional print look. Interface ink switches between light and dark to stay readable on whatever is behind it. The VHS effect (scanlines and a rolling tracking band), grain, vignette and transition glitches can each be turned off; reduced motion follows the system setting.

## Phone apps (Android and iPhone)

The release page also has `Noctune-android.apk` and `Noctune-ios-unsigned.ipa`. They run the same Noctune screen in landscape with touch controls. Your own songs are picked from the phone, and lyrics, official videos, For you and YouTube playlist import work the same way. Spotify works through the Spotify app on the phone (see below).

- **Android:** open the APK and allow installs from your browser or files app when Android asks. Updates install over the old version only when the build was signed with the same key (set the `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD` repository secrets once to keep one key); otherwise uninstall first.
- **iPhone / iPad:** the IPA is not signed, because signing needs a paid Apple developer account. Install it with AltStore, Sideloadly or TrollStore, which sign it with your own Apple ID (free accounts must refresh it every 7 days).

- **Spotify (Android):** in Settings, Connections, create a free app at developer.spotify.com, add the redirect URI `app.noctune.player://callback`, paste its Client ID and connect. Your saved albums, playlists and Liked Songs appear in Noctune and play through the Spotify app on the phone, which Noctune opens for you. Spotify only allows this for Premium accounts. The sign-in tokens are kept in the app's private storage and removed by Settings, Delete all data.
- **Apple Music:** Apple does not let apps play its songs without a paid developer account, so Noctune imports a public playlist from its share link instead (Settings, Connections, Import a playlist) and plays each song as its official video.
- **YouTube:** official videos play in YouTube's own player, and public or unlisted playlists import from their link.
- **Dual-screen handhelds (AYN Thor and similar):** the Android app uses the second screen. In Settings choose the *Main screen* (top or bottom: where the library, player and video show; the app restarts on the other screen when you change it) and the *Second screen* (controls, lyrics and up next, or off). The second screen also has a swap button. The app treats the built-in main display as the top one.

Build them yourself with `npm run build:mobile -w app` and `npx cap sync android` or `npx cap sync ios` inside `app/` (the Capacitor command line needs Node 24), then open `app/android` in Android Studio or `app/ios/App` in Xcode.

## Antivirus warnings

Noctune's Windows and macOS builds are not code-signed yet, and new unsigned apps are often held by antivirus "sandbox" or reputation checks (Avast, AVG, Windows SmartScreen). If Noctune hangs on launch or cannot be closed:

- Restart Windows once to clear held processes, then report the file as a false positive to your antivirus (Avast: avast.com/false-positive-file-form.php).
- Or add an exception for Noctune's install folder (`%LOCALAPPDATA%\Programs\Noctune`).

Signing removes most of this. The release workflow signs Windows builds automatically once `WIN_CERT_PFX_BASE64` (a base64 .pfx) and `WIN_CERT_PASSWORD` are added as repository secrets.

## Demo library

The six demo albums (music, one music video, timed lyrics and cover art) are generated in code: `npm run gen:demo -w app` (needs ffmpeg) recreates `app/public/demo/`. No third-party media is included.

## Website

```bash
npm run build -w website
```

Outputs a static site in `website/dist/`, including the app's web build at `/app/` as the live demo in the hero. Pushes to `main` deploy it to GitHub Pages once Pages is switched on (Settings → Pages → Source: GitHub Actions); it will be at https://kerioxsx.github.io/noctune/.
