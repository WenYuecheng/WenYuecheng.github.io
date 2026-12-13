'use client';

/**
 * Reading-card filtering/disclosure and chronological author/text cards adapted from
 * heiehiehi/XinghuisamaBlogs DailyBriefing.tsx and app/moments/MomentList.tsx,
 * commit 8633e983371acc3b627b88b911143ff0fd31ea23 (CC BY-NC 4.0).
 * See THIRD_PARTY_NOTICES.md and vendor/xinghui for retained attribution/license.
 * Upgraded into "Cloud Library" (/reading/) & "Time Post Office" (/updates/).
 */
import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { m } from 'framer-motion';
import {
  ArrowUpDown,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  Filter,
  LayoutGrid,
  List,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { papers, type Paper } from '../data/reading';
import { routeFor, type Locale } from '../data/site';
import { PREF_KEYS, readStorage, writeStorage, type ReadingViewMode } from '../lib/environment';
import { ApiError, useAuth } from './Auth';
import PageTransition from './PageTransition';
import { useMotionEnabled } from './motion/MotionProvider';
import { ReadingDrawer } from './ReadingDrawer';
import {
  EmptyStationeryDesk,
  PostcardUpdateCard,
  TimePostOfficeTimeline,
} from './TimePostOffice';
import { formatBeijingDate } from '../lib/beijing-date';
import { say } from '../lib/fx';
import { sfxPageTurn, sfxWindChime } from '../lib/sound';

type Update = { id: string; body: string; createdAt: string; updatedAt: string };
type SourceUpdate = Update & { bodyZh: string; bodyEn: string };
type UpdatePage<T = Update> = {
  updates: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

const newestPapers = [...papers].sort((a, b) => b.addedAt.localeCompare(a.addedAt));
const topics = [...new Set(papers.flatMap(paper => paper.tags))].sort();
const topicCounts = Object.fromEntries(
  topics.map(tag => [tag, papers.filter(p => p.tags.includes(tag)).length]),
);
// Top-frequency primary topics shown directly on the single-row toolbar (guaranteed to include Memory & Agents)
const primaryTopics = (() => {
  const ranked = [...topics].sort(
    (a, b) => topicCounts[b] - topicCounts[a] || a.localeCompare(b),
  );
  const top = ranked.slice(0, 6);
  if (topics.includes('Memory') && !top.includes('Memory')) {
    top[top.length - 1] = 'Memory';
  }
  return top;
})();

const BOOKMARK_KEY = 'eugene-reading-bookmarks';
const BOOKMARK_EVENT = 'eugene-bookmarks';
const RECENT_KEY = 'eugene-reading-recent';
const SESSION_STATE_KEY = 'eugene-reading-browse-state';

function readStringList(key: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function useBookmarks() {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    const sync = () => setIds(readStringList(BOOKMARK_KEY));
    sync();
    window.addEventListener(BOOKMARK_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(BOOKMARK_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const toggle = useCallback((id: string) => {
    const current = readStringList(BOOKMARK_KEY);
    const next = current.includes(id)
      ? current.filter(item => item !== id)
      : [...current, id];
    try {
      window.localStorage.setItem(BOOKMARK_KEY, JSON.stringify(next));
    } catch {}
    setIds(next);
    window.dispatchEvent(new Event(BOOKMARK_EVENT));
  }, []);
  return { ids, has: (id: string) => ids.includes(id), toggle };
}

function useRecentPapers() {
  const [recentIds, setRecentIds] = useState<string[]>([]);
  useEffect(() => {
    setRecentIds(readStringList(RECENT_KEY));
  }, []);
  const recordVisit = useCallback((id: string) => {
    const current = readStringList(RECENT_KEY);
    const next = [id, ...current.filter(x => x !== id)].slice(0, 6);
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {}
    setRecentIds(next);
  }, []);
  return { recentIds, recordVisit };
}

function formatBibtex(paper: Paper) {
  const key = paper.id.replace(/[^a-zA-Z0-9]+/g, '');
  return `@article{${key},\n  title = {${paper.title}},\n  year = {${paper.year}},\n  url = {${paper.url}}\n}`;
}

function validUpdatePage(value: UpdatePage) {
  return (
    value &&
    Array.isArray(value.updates) &&
    Number.isInteger(value.page) &&
    value.page >= 1 &&
    Number.isInteger(value.totalPages) &&
    value.totalPages >= 1 &&
    Number.isInteger(value.total) &&
    value.total >= 0 &&
    value.updates.every(
      item =>
        item &&
        typeof item.id === 'string' &&
        typeof item.body === 'string' &&
        typeof item.createdAt === 'string' &&
        typeof item.updatedAt === 'string',
    )
  );
}

function JournalEmblem({ kind }: { kind: 'reading' | 'letters' }) {
  return (
    <svg
      className={`journal-emblem journal-emblem-${kind} ink-draw`}
      viewBox="0 0 180 150"
      width="180"
      height="150"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {kind === 'reading' ? (
        <>
          <path
            className="emblem-wash"
            fill="currentColor"
            fillOpacity=".07"
            stroke="none"
            d="M24 53C39 20 109 14 145 44s16 78-27 85S6 93 24 53Z"
          />
          <path d="M89 117V54c-20-13-43-15-62-9v63c21-6 43-3 62 9Zm0 0V54c20-13 43-15 62-9v63c-21-6-43-3-62 9Z" />
          <path d="M21 53v62c24-6 47-3 68 10 21-13 44-16 68-10V53M38 58c14-2 26 0 39 6M38 69c14-2 26 0 39 6M38 80c14-2 26 0 39 6M101 85c14-6 27-8 39-6M101 96c14-6 27-8 39-6" />
          <path
            className="emblem-bookmark"
            fill="currentColor"
            fillOpacity=".16"
            d="m115 43 13-2v36l-7-5-6 7V43Z"
          />
          <path d="M142 39c-3-17 2-26 12-31M146 24c-10 0-12-5-11-10 7 0 11 3 11 10Zm0-1c8 0 12-5 12-10-7 0-11 3-12 10ZM40 32l-3-8m-5 10-7-3M54 130c20 6 47 6 68-1" />
        </>
      ) : (
        <>
          <path
            className="emblem-wash"
            fill="currentColor"
            fillOpacity=".07"
            stroke="none"
            d="M23 51C37 20 111 18 148 46s13 76-31 84S7 86 23 51Z"
          />
          <path d="m23 61 68-18 65 28-11 59-123-8 1-61Z" />
          <path
            className="emblem-letter"
            fill="currentColor"
            fillOpacity=".06"
            d="m40 76 5-50 88 8-3 58-40 23-50-39Z"
          />
          <path d="m23 61 67 54 66-44M22 122l47-24m76 32-36-31M57 44l57 5m-58 7 46 4M80 18c-3-6-1-11 5-14m3 15 7-8" />
          <g transform="rotate(12 133 40)">
            <path strokeDasharray="2.5 3" d="M115 18h37v45h-37z" />
            <path d="m133 26 3 8 8 3-8 3-3 8-3-8-8-3 8-3 3-8Z" />
            <path d="M123 54h20" />
          </g>
          <path d="M10 136c19-6 29 5 47-1s27 4 43 0M146 143l8-3m1-6 4 2" />
        </>
      )}
    </svg>
  );
}

function JournalChapter({ kind }: { kind: 'reading' | 'letters' }) {
  return (
    <p className="journal-chapter">
      <span className="journal-chapter-rule" aria-hidden="true" />
      <span>{kind === 'reading' ? 'Cloud library' : 'Time post office'}</span>
    </p>
  );
}

function JournalHero({
  kind,
  title,
  intro,
  note,
  compact = false,
}: {
  kind: 'reading' | 'letters';
  title: string;
  intro: string;
  note: string;
  compact?: boolean;
}) {
  return (
    <header
      className={`journal-hero journal-editorial-hero ${compact ? 'is-compact-shelf-hero' : ''}`}
    >
      <div className="journal-hero-copy">
        <JournalChapter kind={kind} />
        <h1>{title}</h1>
        <p className="journal-intro">{intro}</p>
      </div>
      <div className="journal-hero-illustration">
        <JournalEmblem kind={kind} />
        <p className="journal-marginalia">{note}</p>
      </div>
    </header>
  );
}

function PaperBookmark() {
  return (
    <svg
      className="paper-bookmark"
      viewBox="0 0 26 55"
      width="26"
      height="55"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      aria-hidden="true"
      focusable="false"
    >
      <path fill="currentColor" fillOpacity=".12" d="M6 1h14v40l-7-6-7 6V1Z" />
      <path d="M10 8h6m-6 5h6M1 49c8-3 16-3 24 0" />
    </svg>
  );
}

function Pagination({
  page,
  totalPages,
  total,
  locale,
  label,
  busy = false,
  onChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  locale: Locale;
  label: string;
  busy?: boolean;
  onChange: (page: number) => void;
}) {
  const zh = locale === 'zh';
  return (
    <nav className="journal-pagination" aria-label={label}>
      <button
        type="button"
        className="button secondary"
        disabled={busy || page <= 1}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft size={16} />
        {zh ? '上一页' : 'Previous'}
      </button>
      <span aria-live="polite">
        {page} / {Math.max(1, totalPages)}{' '}
        <small>· {zh ? `共 ${total} 条` : `${total} total`}</small>
      </span>
      <button
        type="button"
        className="button secondary"
        disabled={busy || page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        {zh ? '下一页' : 'Next'}
        <ChevronRight size={16} />
      </button>
    </nav>
  );
}

function PaperCard({
  paper,
  locale,
  headingLevel = 'h3',
  saved = false,
  featured = false,
  compactRow = false,
  onToggleSave,
  onOpenDrawer,
}: {
  paper: Paper;
  locale: Locale;
  headingLevel?: 'h2' | 'h3';
  saved?: boolean;
  featured?: boolean;
  compactRow?: boolean;
  onToggleSave?: () => void;
  onOpenDrawer?: (paper: Paper) => void;
}) {
  const zh = locale === 'zh';
  const Heading = headingLevel;
  const [dropping, setDropping] = useState(false);
  const [inked, setInked] = useState<'none' | 'bib' | 'copy'>('none');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const flashInk = (kind: 'bib' | 'copy') => {
    setInked(kind);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setInked('none'), 850);
  };

  const copyPaper = async () => {
    try {
      await navigator.clipboard.writeText(`${paper.title} — ${paper.url}`);
      flashInk('copy');
      say(zh ? '已复制论文链接' : 'Paper link copied');
    } catch {
      say(zh ? '复制失败，请手动复制链接' : 'Could not copy link');
    }
  };

  const copyBibtex = async () => {
    try {
      await navigator.clipboard.writeText(formatBibtex(paper));
      flashInk('bib');
      say(zh ? '已复制 BibTeX 引用' : 'BibTeX citation copied');
    } catch {
      say(zh ? '复制失败，请手动复制 BibTeX' : 'Could not copy BibTeX');
    }
  };

  return (
    <article
      className={`reading-card glass ${featured ? 'is-featured-paper' : ''} ${compactRow ? 'is-bookmark-row' : ''}`}
    >
      <button
        type="button"
        className={`paper-bookmark-btn ${saved ? 'is-saved' : ''} ${dropping ? 'is-dropping' : ''}`}
        aria-pressed={saved}
        aria-label={
          zh
            ? saved
              ? `取消收藏：${paper.title}`
              : `收藏论文：${paper.title}`
            : saved
              ? `Remove bookmark: ${paper.title}`
              : `Bookmark paper: ${paper.title}`
        }
        title={
          zh ? (saved ? '取消收藏' : '加入书单') : saved ? 'Saved' : 'Save to reading list'
        }
        onClick={() => {
          if (!saved) {
            setDropping(true);
            setTimeout(() => setDropping(false), 620);
            sfxWindChime();
          }
          onToggleSave?.();
          say(
            zh
              ? saved
                ? '已从书单移除'
                : '书签已落入书页 · 加入我的书单'
              : saved
                ? 'Removed from reading list'
                : 'Bookmark tucked in · Saved to reading list',
          );
        }}
      >
        <PaperBookmark />
      </button>

      <div className="paper-meta">
        {featured && (
          <span className="featured-shelf-ribbon">
            <Sparkles size={11} />
            {zh ? '书架重点导读' : 'Featured on Shelf'}
          </span>
        )}
        {paper.paperDate ? (
          <time dateTime={paper.paperDate}>{formatBeijingDate(paper.paperDate, locale)}</time>
        ) : (
          <span>{paper.year}</span>
        )}
        <span>{zh ? '论文' : 'Paper'}</span>
      </div>

      <Heading
        className={`paper-title ${onOpenDrawer ? 'is-clickable-title' : ''}`}
        onClick={
          onOpenDrawer
            ? () => {
                sfxPageTurn();
                onOpenDrawer(paper);
              }
            : undefined
        }
      >
        {paper.title}
      </Heading>

      <div className="paper-tags">
        {paper.tags.map(tag => (
          <span key={tag}>#{tag}</span>
        ))}
      </div>

      <p className="paper-summary">{paper.summary[locale]}</p>

      <div className="paper-actions">
        <div className="paper-primary-links">
          <a
            className="paper-link text-link"
            href={paper.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {zh ? '阅读原文' : 'Read the paper'}
            <ArrowUpRight size={16} />
            <span className="sr-only"> — {paper.title}</span>
          </a>
          {onOpenDrawer && (
            <button
              type="button"
              className="paper-drawer-trigger"
              onClick={() => {
                sfxPageTurn();
                onOpenDrawer(paper);
              }}
            >
              <BookOpen size={13} />
              <span>{zh ? '阅读侧笺' : 'Notes'}</span>
            </button>
          )}
        </div>
        <div className="paper-copy-group">
          <button
            type="button"
            className={`paper-bibtex ${inked === 'bib' ? 'is-inked' : ''}`}
            onClick={() => void copyBibtex()}
            aria-label={zh ? `复制 BibTeX：${paper.title}` : `Copy BibTeX: ${paper.title}`}
          >
            <FileText size={13} />
            <span>BibTeX</span>
            {inked === 'bib' && <i className="ink-blot-splash" aria-hidden="true" />}
          </button>
          <button
            type="button"
            className={`paper-copy ${inked === 'copy' ? 'is-inked' : ''}`}
            onClick={() => void copyPaper()}
            aria-label={zh ? `复制链接：${paper.title}` : `Copy link: ${paper.title}`}
          >
            <Copy size={13} />
            <span>{zh ? '复制' : 'Copy'}</span>
            {inked === 'copy' && <i className="ink-blot-splash" aria-hidden="true" />}
          </button>
        </div>
      </div>
      <span className="paper-corner-rule" aria-hidden="true" />
    </article>
  );
}

export function ReadingPage({ locale }: { locale: Locale }) {
  const zh = locale === 'zh';
  const searchId = useId();
  const topicId = useId();
  const motion = useMotionEnabled();
  const { ids: savedIds, has, toggle } = useBookmarks();
  const { recentIds, recordVisit } = useRecentPapers();

  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<'recent' | 'year'>('recent');
  const [savedOnly, setSavedOnly] = useState(false);
  const [viewMode, setViewMode] = useState<ReadingViewMode>('shelf');
  const [drawerPaper, setDrawerPaper] = useState<Paper | null>(null);
  const [moreTopicsOpen, setMoreTopicsOpen] = useState(false);
  const [topicSearch, setTopicSearch] = useState('');
  const restoredRef = useRef(false);

  // Restore reading view preference & last browse session
  useEffect(() => {
    const savedView = readStorage(PREF_KEYS.readingView);
    if (savedView === 'shelf' || savedView === 'list') setViewMode(savedView);
    try {
      const urlTopic = new URLSearchParams(window.location.search).get('topic');
      if (urlTopic && topics.includes(urlTopic)) {
        setTopic(urlTopic);
        restoredRef.current = true;
        return;
      }
      const raw = window.sessionStorage.getItem(SESSION_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          topic?: string;
          page?: number;
          sort?: 'recent' | 'year';
          scrollY?: number;
        };
        if (parsed.topic && topics.includes(parsed.topic)) setTopic(parsed.topic);
        if (parsed.sort === 'recent' || parsed.sort === 'year') setSort(parsed.sort);
        if (typeof parsed.page === 'number' && parsed.page >= 1) setPage(parsed.page);
        if (typeof parsed.scrollY === 'number' && parsed.scrollY > 80) {
          requestAnimationFrame(() =>
            window.scrollTo({ top: parsed.scrollY, behavior: 'instant' }),
          );
        }
      }
    } catch {}
    restoredRef.current = true;
  }, []);

  // Save reading browse position locally
  useEffect(() => {
    if (!restoredRef.current) return;
    const persist = () => {
      try {
        window.sessionStorage.setItem(
          SESSION_STATE_KEY,
          JSON.stringify({ topic, page, sort, scrollY: Math.round(window.scrollY) }),
        );
      } catch {}
    };
    persist();
    window.addEventListener('scroll', persist, { passive: true });
    return () => window.removeEventListener('scroll', persist);
  }, [topic, page, sort]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const list = newestPapers.filter(
      paper =>
        (!savedOnly || savedIds.includes(paper.id)) &&
        (!topic || paper.tags.includes(topic)) &&
        (!needle ||
          [paper.title, ...paper.tags, paper.summary.zh, paper.summary.en]
            .join(' ')
            .toLocaleLowerCase()
            .includes(needle)),
    );
    return sort === 'year'
      ? [...list].sort((a, b) => b.year - a.year || b.addedAt.localeCompare(a.addedAt))
      : list;
  }, [query, topic, savedOnly, savedIds, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / 12));
  const current = Math.min(page, totalPages);
  const pageItems = filtered.slice((current - 1) * 12, current * 12);

  const selectTopic = (next: string) => {
    setTopic(next);
    setPage(1);
    setMoreTopicsOpen(false);
  };

  const visiblePrimaryTopics = useMemo(() => {
    if (topic && !primaryTopics.includes(topic)) {
      return [...primaryTopics.slice(0, 5), topic];
    }
    return primaryTopics;
  }, [topic]);

  const extraTopics = useMemo(() => {
    const needle = topicSearch.trim().toLocaleLowerCase();
    return topics.filter(t => !needle || t.toLocaleLowerCase().includes(needle));
  }, [topicSearch]);

  const recentPapers = useMemo(
    () =>
      recentIds
        .map(id => papers.find(p => p.id === id))
        .filter((p): p is Paper => Boolean(p)),
    [recentIds],
  );

  const openPaperDrawer = (paper: Paper) => {
    recordVisit(paper.id);
    setDrawerPaper(paper);
  };

  return (
    <PageTransition>
      <main id="main" className="journal-page reading-page">
        <div className="wrap">
          <JournalHero
            kind="reading"
            compact
            title={zh ? '最近读过' : 'Reading'}
            intro={
              zh
                ? '读过的论文，留下一句简短记录。点开任意书卷可展开双语侧笺与关联书单。'
                : 'Papers I have read, with a short note on each. Click any title to open the bilingual reading folio.'
            }
            note={zh ? '沿着原文，继续探索。' : 'Follow the source to explore further.'}
          />

          {/* Single-row integrated Cloud Library toolbar */}
          <div className="journal-controls unified-reading-toolbar">
            <label htmlFor={searchId} className="toolbar-search-field">
              <span>{zh ? '搜索论文' : 'Search papers'}</span>
              <input
                id={searchId}
                type="search"
                value={query}
                placeholder={zh ? '标题、主题或简介' : 'Title, topic or summary'}
                onChange={event => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
              />
            </label>

            <label htmlFor={topicId} className="toolbar-topic-select">
              <span>{zh ? '论文主题' : 'Paper topic'}</span>
              <select
                id={topicId}
                value={topic}
                onChange={event => selectTopic(event.target.value)}
              >
                <option value="">{zh ? '所有主题' : 'All topics'}</option>
                {topics.map(tag => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            </label>

            <div className="toolbar-action-cluster">
              <button
                type="button"
                className="journal-sort"
                aria-pressed={sort === 'year'}
                onClick={() => {
                  setSort(value => (value === 'recent' ? 'year' : 'recent'));
                  setPage(1);
                }}
              >
                <ArrowUpDown size={14} />
                <span>
                  {sort === 'recent' ? (zh ? '最近加入' : 'Recent') : zh ? '按年份' : 'By year'}
                </span>
              </button>

              <div
                className="reading-view-switch"
                role="group"
                aria-label={zh ? '目录视图模式' : 'Catalog view mode'}
              >
                <button
                  type="button"
                  aria-pressed={viewMode === 'shelf'}
                  className={viewMode === 'shelf' ? 'is-active' : ''}
                  title={zh ? '封面书架浏览' : 'Shelf cover view'}
                  onClick={() => {
                    setViewMode('shelf');
                    writeStorage(PREF_KEYS.readingView, 'shelf');
                  }}
                >
                  <LayoutGrid size={14} />
                  <span>{zh ? '书架' : 'Shelf'}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'list'}
                  className={viewMode === 'list' ? 'is-active' : ''}
                  title={zh ? '紧凑书签目录' : 'Compact bookmark directory'}
                  onClick={() => {
                    setViewMode('list');
                    writeStorage(PREF_KEYS.readingView, 'list');
                  }}
                >
                  <List size={14} />
                  <span>{zh ? '目录' : 'List'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Single-row primary topic pills + searchable topic popover + count */}
          <div className="reading-filter-strip">
            <div
              className="topic-pills is-single-row"
              role="group"
              aria-label={zh ? '主题快捷筛选' : 'Quick topic filter'}
            >
              <button
                type="button"
                className={`topic-pill ${topic === '' && !savedOnly ? 'is-active' : ''}`}
                aria-pressed={topic === '' && !savedOnly}
                onClick={() => {
                  setSavedOnly(false);
                  selectTopic('');
                }}
              >
                {topic === '' && !savedOnly && (
                  <m.span
                    layoutId="reading-topic-pill"
                    className="topic-pill-bg"
                    transition={
                      motion ? { type: 'spring', stiffness: 420, damping: 34 } : { duration: 0 }
                    }
                    aria-hidden="true"
                  />
                )}
                <span>{zh ? '全部' : 'All'}</span>
                <small>{papers.length}</small>
              </button>

              <button
                type="button"
                className={`topic-pill topic-pill-saved ${savedOnly ? 'is-active' : ''}`}
                aria-pressed={savedOnly}
                onClick={() => {
                  setSavedOnly(value => !value);
                  setPage(1);
                }}
              >
                {savedOnly && (
                  <m.span
                    layoutId="reading-saved-pill"
                    className="topic-pill-bg"
                    transition={
                      motion ? { type: 'spring', stiffness: 420, damping: 34 } : { duration: 0 }
                    }
                    aria-hidden="true"
                  />
                )}
                <Bookmark size={12} />
                <span>{zh ? '我的书单' : 'Saved'}</span>
                <small>{savedIds.length}</small>
              </button>

              {visiblePrimaryTopics.map(tag => (
                <button
                  type="button"
                  key={tag}
                  className={`topic-pill ${topic === tag ? 'is-active' : ''}`}
                  aria-pressed={topic === tag}
                  onClick={() => selectTopic(topic === tag ? '' : tag)}
                >
                  {topic === tag && (
                    <m.span
                      layoutId="reading-topic-pill"
                      className="topic-pill-bg"
                      transition={
                        motion ? { type: 'spring', stiffness: 420, damping: 34 } : { duration: 0 }
                      }
                      aria-hidden="true"
                    />
                  )}
                  <span>{tag}</span>
                  <small>{topicCounts[tag]}</small>
                </button>
              ))}

              <div className="more-topics-anchor">
                <button
                  type="button"
                  className={`topic-pill more-topics-btn ${moreTopicsOpen ? 'is-open' : ''}`}
                  aria-expanded={moreTopicsOpen}
                  onClick={() => setMoreTopicsOpen(v => !v)}
                >
                  <Filter size={12} />
                  <span>
                    {zh
                      ? `全部主题 (${topics.length})`
                      : `All topics (${topics.length})`}
                  </span>
                  <ChevronDown size={12} />
                </button>

                {moreTopicsOpen && (
                  <div className="topics-popover paper-sheet" role="dialog" aria-label={zh ? '搜索全部主题' : 'Search all topics'}>
                    <input
                      type="search"
                      value={topicSearch}
                      onChange={e => setTopicSearch(e.target.value)}
                      placeholder={zh ? '筛选主题标签…' : 'Filter topic tags…'}
                      aria-label={zh ? '筛选主题标签' : 'Filter topic tags'}
                    />
                    <div className="topics-popover-grid">
                      {extraTopics.map(tag => (
                        <button
                          key={tag}
                          type="button"
                          className={`popover-topic-item ${topic === tag ? 'is-active' : ''}`}
                          onClick={() => selectTopic(topic === tag ? '' : tag)}
                        >
                          <span>{tag}</span>
                          <small>{topicCounts[tag]}</small>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <p className="journal-count reading-count" role="status">
              {zh
                ? `${filtered.length} / ${papers.length} 篇论文`
                : `${filtered.length} of ${papers.length} papers`}
            </p>
          </div>

          {recentPapers.length > 0 && (
            <div className="recently-viewed-strip" aria-label={zh ? '最近翻阅' : 'Recently viewed'}>
              <span className="recent-strip-label">
                <Clock size={12} />
                {zh ? '最近翻阅：' : 'Recent:'}
              </span>
              {recentPapers.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className="recent-paper-chip"
                  onClick={() => openPaperDrawer(item)}
                >
                  {item.title}
                </button>
              ))}
            </div>
          )}

          {filtered.length ? (
            <div
              className={`journal-grid ${viewMode === 'list' ? 'is-bookmark-directory' : 'is-bookshelf-grid'}`}
              data-view={viewMode}
            >
              {pageItems.map((paper, idx) => (
                <PaperCard
                  key={paper.id}
                  paper={paper}
                  locale={locale}
                  headingLevel="h2"
                  featured={viewMode === 'shelf' && current === 1 && idx === 0 && !query}
                  compactRow={viewMode === 'list'}
                  saved={has(paper.id)}
                  onToggleSave={() => toggle(paper.id)}
                  onOpenDrawer={openPaperDrawer}
                />
              ))}
            </div>
          ) : (
            <p className="journal-empty glass">
              {savedOnly && !savedIds.length
                ? zh
                  ? '书单还是空的，点右上角书签即可收藏论文。'
                  : 'Your reading list is empty. Click a paper bookmark ribbon to save it.'
                : zh
                  ? '没有找到相关论文，试试其他关键词。'
                  : 'No papers found. Try another search.'}
            </p>
          )}

          {totalPages > 1 && (
            <Pagination
              page={current}
              totalPages={totalPages}
              total={filtered.length}
              locale={locale}
              label={zh ? '论文分页' : 'Paper pages'}
              onChange={setPage}
            />
          )}
        </div>

        <ReadingDrawer
          paper={drawerPaper}
          allPapers={newestPapers}
          locale={locale}
          saved={drawerPaper ? has(drawerPaper.id) : false}
          onToggleSave={toggle}
          onSelectPaper={openPaperDrawer}
          onSelectTag={tag => selectTopic(tag)}
          onClose={() => setDrawerPaper(null)}
        />
      </main>
    </PageTransition>
  );
}

function UpdateCard({
  update,
  locale,
  children,
}: {
  update: Update;
  locale: Locale;
  children?: ReactNode;
}) {
  return (
    <PostcardUpdateCard update={update} locale={locale} expandable={!children}>
      {children}
    </PostcardUpdateCard>
  );
}

function PublicUpdates({ locale, compact = false }: { locale: Locale; compact?: boolean }) {
  const { api } = useAuth();
  const zh = locale === 'zh';
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<UpdatePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const scope = `${locale}:${page}:${compact}`;
  const [loadedScope, setLoadedScope] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    api<UpdatePage>(`/updates?page=${page}&pageSize=${compact ? 3 : 10}&locale=${locale}`, {
      signal: controller.signal,
    })
      .then(result => {
        if (controller.signal.aborted) return;
        if (!validUpdatePage(result)) throw new Error('Invalid updates response');
        setData(result);
        setLoadedScope(scope);
        if (result.page !== page) setPage(result.page);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [api, page, compact, locale, attempt, scope]);

  const visible = loadedScope === scope ? data : null;
  return (
    <>
      {loading && (
        <>
          <p className="updates-status" role="status">
            {zh ? '正在打开动态…' : 'Opening updates…'}
          </p>
          <div className="skeleton-grid updates" aria-hidden="true">
            {Array.from({ length: compact ? 2 : 3 }, (_, i) => (
              <div className="skeleton-card" key={i}>
                <div className="skeleton-line short" />
                <div className="skeleton-line" />
                <div className="skeleton-line mid" />
              </div>
            ))}
          </div>
        </>
      )}
      {error ? (
        <div className="updates-status" role="status">
          <p>{zh ? '暂时无法加载动态，请稍后重试。' : 'Updates are unavailable. Please try again.'}</p>
          <button type="button" className="text-link" onClick={() => setAttempt(value => value + 1)}>
            <RefreshCw size={15} />
            {zh ? '重试' : 'Retry'}
          </button>
        </div>
      ) : (
        visible && (
          <>
            {visible.updates.length ? (
              <TimePostOfficeTimeline updates={visible.updates} locale={locale} compact={compact} />
            ) : (
              <EmptyStationeryDesk locale={locale} />
            )}
            {!compact && visible.updates.length > 0 && visible.totalPages > 1 && (
              <Pagination
                page={visible.page}
                totalPages={visible.totalPages}
                total={visible.total}
                locale={locale}
                label={zh ? '动态分页' : 'Update pages'}
                busy={loading}
                onChange={setPage}
              />
            )}
          </>
        )
      )}
    </>
  );
}

export function UpdatesPage({ locale }: { locale: Locale }) {
  const zh = locale === 'zh';
  return (
    <PageTransition>
      <main id="main" className="journal-page updates-page">
        <div className="wrap">
          <JournalHero
            kind="letters"
            title={zh ? '时光邮局' : 'Notes & updates'}
            intro={
              zh
                ? '按年月寄出的日常明信片。点击任意明信片，即可展开完整的四季信纸。'
                : 'Postcards organized along a postmark timeline. Click any card to unfold the full letter.'
            }
            note={zh ? '寄给日常的一封短信。' : 'A little letter to the everyday.'}
          />
          <PublicUpdates locale={locale} />
        </div>
      </main>
    </PageTransition>
  );
}

export function JournalHome({ locale }: { locale: Locale }) {
  const zh = locale === 'zh';
  const { has, toggle } = useBookmarks();
  return (
    <div className="journal-home">
      <section aria-labelledby="home-reading-title">
        <div className="journal-section-heading journal-editorial-heading">
          <div className="journal-heading-emblem">
            <JournalEmblem kind="reading" />
          </div>
          <div className="journal-heading-copy">
            <JournalChapter kind="reading" />
            <h2 id="home-reading-title">{zh ? '最近读过' : 'Reading'}</h2>
            <p className="journal-marginalia">{zh ? '最近翻过的几页' : 'Recently on my desk'}</p>
          </div>
          <Link className="text-link" href={routeFor(locale, '/reading/')}>
            {zh ? '查看全部论文' : 'All papers'}
            <ArrowUpRight size={16} />
          </Link>
        </div>
        <div className="journal-grid">
          {newestPapers.slice(0, 3).map(paper => (
            <PaperCard
              key={paper.id}
              paper={paper}
              locale={locale}
              saved={has(paper.id)}
              onToggleSave={() => toggle(paper.id)}
            />
          ))}
        </div>
      </section>
      <section aria-labelledby="home-updates-title">
        <div className="journal-section-heading journal-editorial-heading">
          <div className="journal-heading-emblem">
            <JournalEmblem kind="letters" />
          </div>
          <div className="journal-heading-copy">
            <JournalChapter kind="letters" />
            <h2 id="home-updates-title">{zh ? '近况与片刻' : 'Notes & updates'}</h2>
            <p className="journal-marginalia">{zh ? '把片刻写成信' : 'A few moments, written down'}</p>
          </div>
          <Link className="text-link" href={routeFor(locale, '/updates/')}>
            {zh ? '查看全部动态' : 'All updates'}
            <ArrowUpRight size={16} />
          </Link>
        </div>
        <PublicUpdates locale={locale} compact />
      </section>
    </div>
  );
}

function updateError(error: unknown, locale: Locale) {
  const zh = locale === 'zh';
  if (error instanceof ApiError && error.status === 403)
    return zh
      ? '当前账号没有发布权限，已填写的内容会保留。'
      : 'This account cannot publish updates. Your draft is retained.';
  if (error instanceof ApiError && error.status === 422)
    return zh
      ? '请检查正文长度：中文 1–1500 字，英文最多 3000 字。已填写的内容会保留。'
      : 'Check the text lengths: Chinese 1–1500 characters, English up to 3000. Your draft is retained.';
  return zh
    ? '暂时无法完成请求，请稍后重试，已填写的内容会保留。'
    : 'The request could not be completed. Please retry; your draft is retained.';
}

export function UpdatesAdmin({ locale }: { locale: Locale }) {
  const auth = useAuth();
  if (auth.unavailable || auth.user?.role !== 'admin') return null;
  return (
    <div hidden={auth.loading} inert={auth.loading} aria-busy={auth.loading}>
      <UpdatesEditor key={`${auth.revision}:${auth.user.id}:${locale}`} locale={locale} />
    </div>
  );
}

function UpdatesEditor({ locale }: { locale: Locale }) {
  const { api } = useAuth();
  const zh = locale === 'zh';
  const formRef = useRef<HTMLFormElement>(null);
  const post = useRef<AbortController | null>(null);
  const [bodyZh, setBodyZh] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<UpdatePage<SourceUpdate> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => () => post.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    api<UpdatePage<SourceUpdate>>(`/admin/updates?page=${page}&pageSize=10&locale=${locale}`, {
      authenticated: true,
      signal: controller.signal,
    })
      .then(result => {
        if (controller.signal.aborted) return;
        setData(result);
        if (result.page !== page) setPage(result.page);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [api, page, locale, attempt]);

  function resetDraft() {
    setBodyZh('');
    setBodyEn('');
    setEditing(null);
  }
  function edit(update: SourceUpdate) {
    setEditing(update.id);
    setBodyZh(update.bodyZh);
    setBodyEn(update.bodyEn || '');
    setConfirmId(null);
    setStatus('');
    formRef.current?.querySelector('textarea')?.focus();
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !bodyZh.trim() || bodyZh.length > 1500 || bodyEn.length > 3000) return;
    const controller = new AbortController();
    post.current = controller;
    setBusy(true);
    setStatus('');
    try {
      await api<SourceUpdate>(
        editing ? `/admin/updates/${encodeURIComponent(editing)}` : '/admin/updates',
        {
          method: editing ? 'PATCH' : 'POST',
          body: { bodyZh, bodyEn },
          authenticated: true,
          signal: controller.signal,
        },
      );
      if (controller.signal.aborted) return;
      setStatus(
        editing ? (zh ? '修改已保存。' : 'Changes saved.') : zh ? '动态已发布。' : 'Update published.',
      );
      resetDraft();
      setPage(1);
      setAttempt(value => value + 1);
    } catch (error) {
      if (!controller.signal.aborted) setStatus(updateError(error, locale));
    } finally {
      if (post.current === controller) post.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  async function remove(id: string) {
    if (busy || confirmId !== id) return;
    const controller = new AbortController();
    post.current = controller;
    setBusy(true);
    setStatus('');
    try {
      await api<void>(`/admin/updates/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        body: {},
        authenticated: true,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (editing === id) resetDraft();
      setConfirmId(null);
      setStatus(zh ? '动态已删除。' : 'Update deleted.');
      setAttempt(value => value + 1);
    } catch (error) {
      if (!controller.signal.aborted) setStatus(updateError(error, locale));
    } finally {
      if (post.current === controller) post.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <section className="updates-admin" aria-labelledby="updates-admin-title">
      <div className="journal-section-heading">
        <div>
          <p className="section-kicker">{zh ? '公开动态管理' : 'Public updates'}</p>
          <h2 id="updates-admin-title">{zh ? '发布动态' : 'Publish an update'}</h2>
        </div>
      </div>
      <form ref={formRef} className="updates-form glass" onSubmit={event => void submit(event)}>
        <h3>{editing ? (zh ? '编辑动态' : 'Edit update') : zh ? '写下新的片刻' : 'Write a new note'}</h3>
        <label>
          <span>{zh ? '中文正文' : 'Chinese text'}</span>
          <textarea
            aria-label={zh ? '中文正文' : 'Chinese text'}
            rows={5}
            required
            maxLength={1500}
            disabled={busy}
            value={bodyZh}
            onChange={event => setBodyZh(event.target.value)}
          />
          <small>{bodyZh.length} / 1500</small>
        </label>
        <label>
          <span>English (optional)</span>
          <textarea
            aria-label="English (optional)"
            rows={4}
            maxLength={3000}
            disabled={busy}
            value={bodyEn}
            onChange={event => setBodyEn(event.target.value)}
          />
          <small>{bodyEn.length} / 3000</small>
        </label>
        <p className="updates-form-hint">
          {zh
            ? '英文留空时，英文页面将展示中文正文。'
            : 'Leave English empty to show the Chinese text on the English page.'}
        </p>
        <div className="update-editor-actions">
          <button className="button primary" disabled={busy || !bodyZh.trim()}>
            {busy
              ? zh
                ? '正在保存…'
                : 'Saving…'
              : editing
                ? zh
                  ? '保存修改'
                  : 'Save changes'
                : zh
                  ? '发布动态'
                  : 'Publish update'}
          </button>
          {editing && (
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => {
                resetDraft();
                setStatus('');
              }}
            >
              {zh ? '取消编辑' : 'Cancel edit'}
            </button>
          )}
        </div>
      </form>
      {status && (
        <p className="updates-status" role="status">
          {status}
        </p>
      )}
      <div className="journal-section-heading">
        <h3>{zh ? '已发布动态' : 'Published updates'}</h3>
        <button
          type="button"
          className="text-link"
          disabled={busy || loading}
          onClick={() => setAttempt(value => value + 1)}
        >
          <RefreshCw size={15} />
          {zh ? '刷新动态' : 'Refresh updates'}
        </button>
      </div>
      {loading ? (
        <p role="status">{zh ? '正在加载动态…' : 'Loading updates…'}</p>
      ) : loadError ? (
        <p className="updates-status" role="status">
          {zh
            ? '暂时无法加载已发布动态，请重试。'
            : 'Published updates could not be loaded. Please retry.'}
        </p>
      ) : (
        data && (
          <>
            {data.updates.length ? (
              <div className="updates-list">
                {data.updates.map(update => (
                  <UpdateCard
                    key={update.id}
                    update={{
                      ...update,
                      body: locale === 'en' ? update.bodyEn || update.bodyZh : update.bodyZh,
                    }}
                    locale={locale}
                  >
                    <div className="update-editor-actions">
                      {confirmId === update.id ? (
                        <>
                          <p>{zh ? '确定删除这条公开动态？' : 'Delete this public update?'}</p>
                          <button
                            type="button"
                            className="button secondary"
                            disabled={busy}
                            onClick={() => void remove(update.id)}
                          >
                            {zh ? '确认删除' : 'Confirm delete'}
                          </button>
                          <button
                            type="button"
                            className="text-link"
                            disabled={busy}
                            onClick={() => setConfirmId(null)}
                          >
                            {zh ? '取消' : 'Cancel'}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="text-link"
                            disabled={busy}
                            onClick={() => edit(update)}
                          >
                            {zh ? '编辑' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            className="text-link"
                            disabled={busy}
                            onClick={() => setConfirmId(update.id)}
                          >
                            {zh ? '删除' : 'Delete'}
                          </button>
                        </>
                      )}
                    </div>
                  </UpdateCard>
                ))}
              </div>
            ) : (
              <p className="journal-empty">{zh ? '还没有发布动态。' : 'No updates published yet.'}</p>
            )}
            {data.totalPages > 1 && (
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                total={data.total}
                locale={locale}
                label={zh ? '管理动态分页' : 'Manage update pages'}
                busy={busy}
                onChange={setPage}
              />
            )}
          </>
        )
      )}
    </section>
  );
}
