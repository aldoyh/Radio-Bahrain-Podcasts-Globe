export interface PodcastItem {
  id: string;
  type: 'playlist' | 'video';
  title: string;
  description: string;
  publishedAt: string;
  itemCount?: number;
  thumbnailUrl: string;
}

export interface PodcastFeedResponse {
  success: boolean;
  playlists: PodcastItem[];
  videos: PodcastItem[];
  all: PodcastItem[];
}

export const GLOBE_RADIUS = 6.2;
export const CARD_ASPECT_RATIO = 16 / 9;
export const TOTAL_CARDS = 140;
