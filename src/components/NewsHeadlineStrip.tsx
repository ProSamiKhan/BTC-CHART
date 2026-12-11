import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RefreshCw } from 'lucide-react';
import {
  fetchLiveHeadlines,
  formatRelativeTime,
  type NewsHeadline,
} from '../services/newsService';

const ROTATION_INTERVAL_MS = 10000;
const REFRESH_INTERVAL_MS = 5 * 60 * 1000;

export function NewsHeadlineStrip() {
  const [headlines, setHeadlines] = useState<NewsHeadline[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [unavailableReason, setUnavailableReason] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const loadHeadlines = useCallback(async (isInitial: boolean) => {
    if (isInitial) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }

    const result = await fetchLiveHeadlines();

    if (result.headlines.length > 0) {
      setHeadlines(result.headlines);
      setUnavailableReason(null);
      setActiveIndex((prev) => (prev >= result.headlines.length ? 0 : prev));
    } else {
      setHeadlines([]);
      setUnavailableReason(
        result.unavailableReason ?? 'Live news wire unavailable — retrying automatically'
      );
    }

    setIsLoading(false);
    setIsRefreshing(false);
  }, []);

  // Initial fetch + periodic 5-minute background refresh for 24/7 broadcast
  useEffect(() => {
    void loadHeadlines(true);
    const refreshTimer = window.setInterval(() => {
      void loadHeadlines(false);
    }, REFRESH_INTERVAL_MS);

    return () => window.clearInterval(refreshTimer);
  }, [loadHeadlines]);

  // Smooth headline rotation
  useEffect(() => {
    if (headlines.length <= 1 || isPaused || isHovered) return;

    const rotateTimer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % headlines.length);
    }, ROTATION_INTERVAL_MS);

    return () => window.clearInterval(rotateTimer);
  }, [headlines.length, isPaused, isHovered]);

  const currentHeadline = headlines[activeIndex] ?? null;
  const relativeTime = currentHeadline
    ? formatRelativeTime(currentHeadline.publishedAt)
    : null;

  const handlePrev = () => {
    if (headlines.length === 0) return;
    setActiveIndex((prev) => (prev - 1 + headlines.length) % headlines.length);
  };

  const handleNext = () => {
    if (headlines.length === 0) return;
    setActiveIndex((prev) => (prev + 1) % headlines.length);
  };

  return (
    <footer
      aria-label="Live market headlines"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="flex h-[46px] shrink-0 items-center justify-between gap-4 border-t border-[#1A2438] bg-[#0A101D] pr-4"
    >
      {/* Broadcast Lower-Third Label */}
      <div className="flex h-full shrink-0 items-center border-r border-[#1A2438] bg-[#0E1729] px-4">
        <span className="font-display text-[11px] font-bold tracking-[0.16em] text-[#D4AF37] whitespace-nowrap">
          HEADLINES
        </span>
      </div>

      {/* Main Single-Line Broadcast Headline Area */}
      <div className="flex flex-1 items-center min-w-0 overflow-hidden">
        {isLoading ? (
          <p className="text-xs text-slate-400 truncate">
            Connecting to live financial news wire...
          </p>
        ) : currentHeadline ? (
          <div
            key={currentHeadline.id}
            className="animate-headline-enter flex items-center gap-2.5 min-w-0 w-full"
          >
            <span className="text-[11px] font-semibold tracking-wide text-[#D4AF37] whitespace-nowrap shrink-0">
              {currentHeadline.source}
            </span>
            <span aria-hidden="true" className="text-slate-600 shrink-0">
              ·
            </span>
            {currentHeadline.link ? (
              <a
                href={currentHeadline.link}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-[14px] font-medium text-[#F8FAFC] transition-colors hover:text-[#E8CA68] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37]"
              >
                {currentHeadline.title}
              </a>
            ) : (
              <p className="truncate text-[14px] font-medium text-[#F8FAFC]">
                {currentHeadline.title}
              </p>
            )}
            {relativeTime && (
              <>
                <span aria-hidden="true" className="hidden sm:inline text-slate-600 shrink-0">
                  ·
                </span>
                <span className="hidden sm:inline font-mono text-[11px] text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                  {relativeTime}
                </span>
              </>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-400 truncate">
            {unavailableReason ?? 'Live news wire unavailable — retrying automatically'}
          </p>
        )}
      </div>

      {/* Compact Headline Controls */}
      <div className="flex items-center gap-2 shrink-0 border-l border-[#1A2438] pl-3">
        {headlines.length > 0 && (
          <>
            <span className="hidden sm:inline font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
              {String(activeIndex + 1).padStart(2, '0')} /{' '}
              {String(headlines.length).padStart(2, '0')}
            </span>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous headline"
                className="flex h-7 w-7 items-center justify-center rounded-[2px] text-slate-400 transition-colors hover:bg-[#152036] hover:text-white focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                aria-label={isPaused ? 'Resume headline rotation' : 'Pause headline rotation'}
                aria-pressed={isPaused}
                className="flex h-7 w-7 items-center justify-center rounded-[2px] text-slate-400 transition-colors hover:bg-[#152036] hover:text-white focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
              >
                {isPaused ? (
                  <Play className="h-3 w-3 text-[#D4AF37]" aria-hidden="true" />
                ) : (
                  <Pause className="h-3 w-3" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next headline"
                className="flex h-7 w-7 items-center justify-center rounded-[2px] text-slate-400 transition-colors hover:bg-[#152036] hover:text-white focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => void loadHeadlines(false)}
          disabled={isRefreshing}
          aria-label="Refresh headlines"
          title="Refresh live headlines"
          className="flex h-7 w-7 items-center justify-center rounded-[2px] text-slate-400 transition-colors hover:bg-[#152036] hover:text-[#D4AF37] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-[#D4AF37]' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>
    </footer>
  );
}
