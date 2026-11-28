# Website: a scroll-driven 3D Noctune

## Why
The site is tidy but static. The user wants it to feel as crafted as a high-end
agency site (reference: their video of a 3D, scroll-driven agency page with huge
type and a dramatic colour change). Same level of craft, in Noctune's own world;
no copying of that site's look (no chains, no spiky star).

## Goals
1. A real 3D centrepiece built from Noctune's objects: the stacked album sleeves
   and the CD, reacting to scroll (and gently to the mouse).
2. Huge, confident display type for the headline moments.
3. A dramatic colour change partway down: from the warm paper/halftone day into
   the blue night (the app's own "blue transition").
4. Still fast, readable and usable: download buttons always one click away.

## Non-goals / anti-goals
- No copy of the reference site's shapes, layout or wording.
- No sound on the page; no autoplaying audio.
- Not a reason to lose content: features, sources, download and privacy links
  stay, readable without the 3D.
- Failure even if it "works": janky scroll on a normal laptop, a blank page
  while 3D loads, text hidden behind the scene, or phones overheating.

## Approach (chosen: 1)
1. **Chosen: real 3D with three.js**, a scroll timeline, and a post effect for
   Noctune's halftone dots and VHS lines. ~150 KB extra (gzipped).
2. CSS 3D layers: lighter but clearly cheaper-looking. Used as the light version.
3. Pre-rendered frames scrubbed by scroll: several MB, not interactive.

## The scroll story (my calls)
Pinned full-screen canvas behind the page; sections scroll over it.
1. **Hero (day):** the sleeve stack floating at an angle over the halftone city,
   slowly turning toward the mouse. Giant "NOCTUNE" wordmark behind it, small
   line + Download button in front.
2. **"The disc slides out":** scrolling pulls the front sleeve forward; the CD
   slides out of it and starts spinning; the camera follows the disc.
3. **"Your whole library":** the sleeves fan out across the screen like a deck,
   each with demo album art; the disc floats among them.
4. **Night falls:** a sweep of colour: the background, light and type turn from
   paper to deep blue with a cool cyan rim light on the disc (the app's blue
   transition). Lyrics-style big type rolls by ("lyrics follow the song").
5. **Videos / sources:** the disc becomes a screen-like glow; the sources list
   (local files, Spotify, YouTube) appears over it.
6. **Download:** everything settles: one sleeve, disc in, giant "DOWNLOAD" type,
   the OS-aware download button.

## Look
- Halftone + light VHS scanlines as a full-screen shader pass (subtle; text stays crisp, drawn by HTML on top).
- Materials: printed card sleeves (demo album art), a silver CD with rainbow sheen.
- Type: the app's Barlow Condensed for giant words, IBM Plex Mono for small text.

## Light version (my calls)
- Phones, low-power devices, failed WebGL, or `prefers-reduced-motion`: CSS 3D
  sleeves and disc with gentle scroll movement (approach 2), same story and colours.
- The page renders its text and download button immediately; the 3D fades in when ready.

## Build notes for the builder
- Three.js vendored into website/vendor (no CDN at runtime), loaded as a module.
- Demo album covers from app/public/demo reused as sleeve textures.
- Keep the existing download logic, privacy link, live demo section (moved lower).
- Target 60 fps on a mid laptop; pause rendering when the canvas is off screen or the tab hidden.
- Verify in a real browser at 1280 and 375 widths, with reduced motion on and off.

## Risks
- Performance on weak GPUs (mitigated by the light version and resolution scaling).
- Size: the page grows by ~150-250 KB.
