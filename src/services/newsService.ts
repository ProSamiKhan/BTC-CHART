export interface NewsHeadline {
  id: string;
  title: string;
  source: string;
  publishedAt: string | null;
  link: string | null;
}

export interface NewsFetchResult {
  headlines: NewsHeadline[];
  updatedAt: Date;
  unavailableReason: string | null;
}

interface RssSource {
  name: string;
  url: string;
}

const PUBLIC_RSS_SOURCES: RssSource[] = [
  {
    name: 'CoinDesk',
    url: 'https://www.coindesk.com/arc/outboundfeeds/rss/',
  },
  {
    name: 'Yahoo Finance',
    url: 'https://finance.yahoo.com/news/rssindex',
  },
  {
    name: 'Cointelegraph',
    url: 'https://cointelegraph.com/rss',
  },
];

const MAX_HEADLINES = 8;
const FETCH_TIMEOUT_MS = 8500;

function decodeTextSafely(raw: string): string {
  const withoutTags = raw.replace(/<[^>]*>/g, ' ');
  const decoded = withoutTags
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, num: string) => {
      const code = Number.parseInt(num, 10);
      return Number.isFinite(code) && code >= 32 && code < 65535 ? String.fromCharCode(code) : '';
    });
  return decoded.replace(/\s+/g, ' ').trim();
}

function sanitizeExternalUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchSingleRssFeed(source: RssSource): Promise<NewsHeadline[]> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const endpoint = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(source.url)}`;
    const response = await fetch(endpoint, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      return [];
    }

    const payload = (await response.json()) as {
      status?: string;
      items?: Array<{
        title?: string;
        pubDate?: string;
        link?: string;
        guid?: string;
      }>;
    };

    if (payload.status !== 'ok' || !Array.isArray(payload.items)) {
      return [];
    }

    return payload.items
      .slice(0, 5)
      .map((item, idx) => {
        const cleanTitle = typeof item.title === 'string' ? decodeTextSafely(item.title) : '';
        if (!cleanTitle || cleanTitle.length < 12) return null;

        return {
          id: `${source.name.toLowerCase().replace(/\s+/g, '-')}-${idx}-${cleanTitle.slice(0, 24)}`,
          title: cleanTitle,
          source: source.name,
          publishedAt: typeof item.pubDate === 'string' ? item.pubDate : null,
          link: sanitizeExternalUrl(item.link),
        } satisfies NewsHeadline;
      })
      .filter((entry): entry is NewsHeadline => entry !== null);
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchLiveHeadlines(): Promise<NewsFetchResult> {
  const results = await Promise.allSettled(PUBLIC_RSS_SOURCES.map(fetchSingleRssFeed));

  const combined: NewsHeadline[] = [];
  const seenTitles = new Set<string>();

  // Interleave items across feeds so both crypto and global macro markets are represented
  const feedBuckets = results
    .filter((r): r is PromiseFulfilledResult<NewsHeadline[]> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((bucket) => bucket.length > 0);

  let round = 0;
  while (combined.length < MAX_HEADLINES && round < 5) {
    let addedInRound = false;
    for (const bucket of feedBuckets) {
      const candidate = bucket[round];
      if (!candidate) continue;
      const normalizedKey = candidate.title.toLowerCase();
      if (!seenTitles.has(normalizedKey)) {
        seenTitles.add(normalizedKey);
        combined.push(candidate);
        addedInRound = true;
        if (combined.length >= MAX_HEADLINES) break;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }

  if (combined.length === 0) {
    return {
      headlines: [],
      updatedAt: new Date(),
      unavailableReason: 'Live news wire temporarily unavailable — automatic retry active',
    };
  }

  return {
    headlines: combined,
    updatedAt: new Date(),
    unavailableReason: null,
  };
}

export function formatRelativeTime(publishedAt: string | null): string | null {
  if (!publishedAt) return null;
  const parsedDate = new Date(publishedAt.replace(' ', 'T') + (publishedAt.includes('Z') || publishedAt.includes('+') ? '' : 'Z'));
  if (Number.isNaN(parsedDate.getTime())) return null;

  const diffMs = Date.now() - parsedDate.getTime();
  if (diffMs < 0) return 'Just now';

  const diffMinutes = Math.floor(diffMs / 60000);
  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}
