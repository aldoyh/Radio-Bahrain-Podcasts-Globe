import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shuffle } from 'lucide-react';
import GalleryGlobe from './components/GalleryGlobe';
import LocationDetailsScreen from './components/LocationDetailsScreen';
import LoadingOverlay from './components/LoadingOverlay';
import { PodcastFeedResponse, PodcastItem, TOTAL_CARDS } from './data';

type FeedFilter = 'all' | 'playlists' | 'videos';

function interleaveFeeds(playlists: PodcastItem[], videos: PodcastItem[], limit: number): PodcastItem[] {
  const result: PodcastItem[] = [];
  const seen = new Set<string>();
  let pi = 0;
  let vi = 0;

  while (result.length < limit && (pi < playlists.length || vi < videos.length)) {
    if (pi < playlists.length) {
      const p = playlists[pi++];
      if (!seen.has(p.thumbnailUrl)) {
        seen.add(p.thumbnailUrl);
        result.push(p);
      }
    }
    if (result.length >= limit) break;
    if (vi < videos.length) {
      const v = videos[vi++];
      if (!seen.has(v.thumbnailUrl)) {
        seen.add(v.thumbnailUrl);
        result.push(v);
      }
    }
  }

  return result;
}

function shuffleArray<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function App() {
  const [feed, setFeed] = useState<PodcastFeedResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [selectedItem, setSelectedItem] = useState<PodcastItem | null>(null);

  const loadFeed = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/podcasts');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: PodcastFeedResponse = await res.json();
      if (!data.success) {
        throw new Error('Failed to load feed');
      }
      setFeed(data);
    } catch (err) {
      console.error('Error loading podcast feeds:', err);
      setLoadError('Unable to load podcast thumbnails right now.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const visibleItems = useMemo(() => {
    if (!feed) return [];
    if (filter === 'playlists') {
      const list = shuffleSeed > 0 ? shuffleArray(feed.playlists) : feed.playlists;
      return list.slice(0, TOTAL_CARDS);
    }
    if (filter === 'videos') {
      const list = shuffleSeed > 0 ? shuffleArray(feed.videos) : feed.videos;
      return list.slice(0, TOTAL_CARDS);
    }
    if (shuffleSeed > 0) {
      return shuffleArray(feed.all).slice(0, TOTAL_CARDS);
    }
    return interleaveFeeds(feed.playlists, feed.videos, TOTAL_CARDS);
  }, [feed, filter, shuffleSeed]);

  return (
    <div className="w-full h-full relative bg-[#07080d] overflow-hidden">
      <AnimatePresence>
        {isLoading && (
          <motion.div
            key="loading-overlay"
            className="absolute inset-0 z-40 bg-[#07080d]"
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: 'easeInOut' }}
          >
            <LoadingOverlay />
          </motion.div>
        )}
      </AnimatePresence>

      {loadError && !isLoading ? (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#07080d] p-6 text-center">
          <p className="font-sans text-sm text-zinc-300 mb-4">{loadError}</p>
          <button
            onClick={() => void loadFeed()}
            className="px-5 py-2.5 border border-zinc-200 text-xs font-mono uppercase tracking-widest text-white hover:bg-white hover:text-zinc-950 transition-colors"
          >
            Retry
          </button>
        </div>
      ) : null}

      {!isLoading && !loadError && visibleItems.length > 0 && (
        <>
          <motion.div
            initial={{ scale: 1, opacity: 0 }}
            animate={{
              scale: selectedItem ? 0.85 : 1,
              opacity: selectedItem ? 0.25 : 1,
            }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute inset-0 ${selectedItem ? 'pointer-events-none' : ''}`}
          >
            <GalleryGlobe
              items={visibleItems}
              isInteractive={!selectedItem}
              onSelect={(item) => setSelectedItem(item)}
            />
          </motion.div>

          {!selectedItem && (
            <motion.header
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.2 }}
              className="pointer-events-none absolute top-6 left-6 right-6 flex items-baseline justify-between z-30"
            >
              <span className="font-display text-lg font-bold tracking-tight text-white">
                Podcasts Gallery
              </span>
              {feed && (
                <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                  {feed.playlists.length} Playlists · {feed.videos.length} Episodes
                </span>
              )}
            </motion.header>
          )}

          {!selectedItem && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.3 }}
              className="absolute bottom-7 left-0 right-0 flex justify-center z-30 px-4 pointer-events-none"
            >
              <div className="pointer-events-auto inline-flex items-center bg-zinc-950/92 border border-zinc-800 shadow-2xl">
                {(
                  [
                    { key: 'all', label: 'All' },
                    { key: 'playlists', label: 'Playlists' },
                    { key: 'videos', label: 'Episodes' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => {
                      setFilter(tab.key);
                      setShuffleSeed(0);
                    }}
                    className={`px-4 py-2 text-[11px] font-mono uppercase tracking-widest transition-colors ${
                      filter === tab.key
                        ? 'bg-white text-zinc-950 font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
                <button
                  onClick={() => setShuffleSeed((s) => s + 1)}
                  title="Shuffle thumbnails"
                  className="px-3.5 py-2 border-l border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Shuffle</span>
                </button>
              </div>
            </motion.div>
          )}
        </>
      )}

      <AnimatePresence>
        {selectedItem && (
          <LocationDetailsScreen
            key={`${selectedItem.type}-${selectedItem.id}`}
            item={selectedItem}
            onClose={() => setSelectedItem(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
