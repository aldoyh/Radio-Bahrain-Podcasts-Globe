# Podcasts Gallery

An interactive 3D spherical WebGL gallery showcasing podcast playlists and episode thumbnails. Drag to rotate with momentum, zoom smoothly inside the sphere, filter between playlists and episodes, and click any card to inspect full details.

![Podcasts Gallery](./screenshot.png)

## Features

- **Interactive 3D Spherical Mosaic**: Curved 16:9 thumbnail cards arranged in staggered latitude rings (`generateSphericalGrid`) for narrow, uniform spacing across the sphere.
- **WebGL Post-Processing Bloom**: Custom Three.js `EffectComposer` pipeline (`RenderPass`, `UnrealBloomPass`, and `OutputPass` with ACES Filmic tone mapping) creating a soft luminous halo around bright thumbnail highlights.
- **Smooth Camera & Inertia Controls**: Free drag-to-rotate with momentum damping, ambient idle rotation, and scroll-wheel zoom deep into the interior of the sphere.
- **Live Podcast Feeds & Thumbnail Proxy**: Server-side Express endpoints (`/api/podcasts` and `/api/thumbnail`) fetch, deduplicate, and cache feed data and artwork from:
  - `https://podcasts.adhari.com/data/playlists.json`
  - `https://podcasts.adhari.com/data/videos-all.json`
- **Browse & Inspect**: Switch between **All**, **Playlists**, and **Episodes**, **Shuffle** through 555 unique thumbnails, hover for RTL-aware titles, and click any card to view its full artwork, metadata, and description.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Motion
- **3D & Shaders**: Three.js, React Three Fiber (`@react-three/fiber`), `UnrealBloomPass` / `EffectComposer`
- **Backend**: Express (`server.ts`) with in-memory feed & thumbnail caching and Vite middleware in development

## Getting Started

### Prerequisites

- Node.js 20+
- npm

### Installation & Development

```bash
npm install
npm run dev
```

The server starts on `http://localhost:3000`.

### Production Build

```bash
npm run build
npm start
```

### Type Checking

```bash
npm run lint
```

## Project Structure

- `server.ts` — Express server providing `/api/podcasts`, `/api/thumbnail` image proxy/cache, and Vite/static serving
- `src/App.tsx` — Feed loading, filter/shuffle controls, and detail modal state
- `src/data.ts` — Podcast feed types and sphere layout constants
- `src/utils/math.ts` — Staggered spherical grid generator (`generateSphericalGrid`)
- `src/components/GalleryGlobe.tsx` — WebGL `<Canvas>`, camera zoom controller, pointer drag/hover handling, and `BloomComposer` post-processing
- `src/components/Globe.tsx` — Rotating sphere group and card placement
- `src/components/Card.tsx` — Curved 16:9 card mesh, concurrent texture loader, and hover glow tint
- `src/components/LocationDetailsScreen.tsx` — Detail modal displaying full thumbnail, episode/playlist metadata, and description
- `src/components/LoadingOverlay.tsx` — Initial loading screen
