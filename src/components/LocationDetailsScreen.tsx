import { X } from 'lucide-react';
import { motion } from 'motion/react';
import { PodcastItem } from '../data';

interface PodcastDetailsProps {
  item: PodcastItem;
  onClose: () => void;
}

function formatPublishedDate(raw: string): string {
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function LocationDetailsScreen({ item, onClose }: PodcastDetailsProps) {
  const formattedDate = formatPublishedDate(item.publishedAt);
  const metaParts: string[] = [item.type === 'playlist' ? 'Playlist' : 'Episode'];
  if (item.type === 'playlist' && item.itemCount) {
    metaParts.push(`${item.itemCount} episodes`);
  }
  if (formattedDate) {
    metaParts.push(formattedDate);
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="absolute inset-0 z-50 flex items-center justify-center p-4 sm:p-10"
    >
      <div className="absolute inset-0 bg-black/20 backdrop-blur-[2px]" onClick={onClose} />

      <motion.div
        initial={{ scale: 0.92, opacity: 0, y: 16 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.92, opacity: 0, y: 16 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white shadow-[0_0_80px_rgba(0,0,0,0.18)] flex flex-col md:flex-row w-full max-w-5xl max-h-[85vh] relative z-10 overflow-hidden border border-gray-200"
      >
        <button
          onClick={onClose}
          aria-label="Close details"
          className="absolute top-4 right-4 p-2.5 bg-white hover:bg-gray-100 transition-colors z-20 shadow-sm border border-gray-200 flex items-center justify-center"
        >
          <X className="w-5 h-5 text-gray-900" />
        </button>

        <div className="w-full md:w-[52%] bg-neutral-950 flex-shrink-0 flex items-center justify-center overflow-hidden">
          <img
            src={item.thumbnailUrl}
            alt={item.title}
            className="w-full aspect-video object-cover"
          />
        </div>

        <div className="w-full md:w-[48%] flex flex-col p-6 sm:p-8 md:p-10 overflow-y-auto bg-white justify-center">
          <div className="text-[11px] font-mono uppercase tracking-widest text-gray-400 mb-3">
            {metaParts.join(' · ')}
          </div>

          <h1
            dir="auto"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 mb-5 leading-snug break-words"
          >
            {item.title}
          </h1>

          {item.description ? (
            <p
              dir="auto"
              className="font-sans text-gray-600 text-sm sm:text-base leading-relaxed whitespace-pre-line break-words"
            >
              {item.description}
            </p>
          ) : (
            <p className="font-sans text-gray-500 text-sm sm:text-base leading-relaxed">
              {item.type === 'playlist' && item.itemCount
                ? `Featured podcast playlist containing ${item.itemCount} episodes.`
                : 'Featured podcast item from the Podcasts Gallery feed.'}
            </p>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
