export type AnnouncementTag = 'new' | 'improved' | 'experimental';

export type Announcement = {
  /** Increasing integer that sets the order; never reuse or change it. */
  id: number;
  /** Texts live under `announcements.<key>` in every translation.json. */
  key: string;
  /** ISO date (YYYY-MM-DD), only for display. */
  date: string;
  version: string;
  tag: AnnouncementTag;
  /** Path of a screenshot, e.g. `/announcements/year-planner.webp`. */
  image?: string;
  /** In-app route opened by the action button. */
  route?: string;
};

const entries: Announcement[] = [
  {
    id: 1,
    key: 'themes',
    date: '2026-08-15',
    version: '10.4.0',
    tag: 'new',
    image: '/announcements/themes.webp',
    route: '/profile',
  },
  {
    id: 2,
    key: 'yearPlanner',
    date: '2026-12-07',
    version: '10.8.0',
    tag: 'experimental',
    image: '/announcements/year-planner.webp',
    route: '/profile',
  },
  {
    id: 3,
    key: 'mcp',
    date: '2026-12-11',
    version: '10.11.0',
    tag: 'new',
    image: '/announcements/mcp.webp',
    route: '/profile',
  },
  {
    id: 4,
    key: 'cashLikeAssets',
    date: '2026-12-23',
    version: '10.12.0',
    tag: 'new',
    route: '/invest/assets',
  },
  {
    id: 5,
    key: 'marketPriceAssets',
    date: '2026-12-24',
    version: '10.12.0',
    tag: 'new',
    route: '/invest/assets',
  },
  {
    id: 6,
    key: 'followAssetValue',
    date: '2026-12-30',
    version: '10.15.0',
    tag: 'new',
    image: '/announcements/follow-asset-value.webp',
    route: '/accounts',
  },
];

/** Every announcement, newest first. */
export const announcements = entries.sort((a, b) => b.id - a.id);

export const LATEST_ANNOUNCEMENT_ID = announcements[0]?.id ?? 0;
