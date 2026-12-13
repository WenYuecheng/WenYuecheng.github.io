'use client';
import { useMemo, useState, type ReactNode } from 'react';
import { detectSeason, SEASON_LABELS, type Season } from '../lib/environment';
import type { Locale } from '../data/site';
import { sfxPageTurn } from '../lib/sound';

export type PostUpdate = {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
};

export function formatBeijingDate(value: string, locale: Locale) {
  return new Date(value).toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-GB', {
    year: 'numeric',
    month: locale === 'zh' ? 'long' : 'short',
    day: 'numeric',
    timeZone: 'Asia/Shanghai',
  });
}

function formatMonthStamp(value: string, locale: Locale): { key: string; label: string } {
  const d = new Date(value);
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    timeZone: 'Asia/Shanghai',
  }).format(d);
  const [yr, mo] = parts.split('-');
  const key = `${yr}-${mo}`;
  const label =
    locale === 'zh'
      ? `${yr} 年 ${Number(mo)} 月`
      : d.toLocaleDateString('en-GB', {
          year: 'numeric',
          month: 'long',
          timeZone: 'Asia/Shanghai',
        });
  return { key, label };
}

function PostalMark({ season }: { season: Season }) {
  return (
    <svg
      className={`update-postmark season-${season} ink-draw`}
      viewBox="0 0 116 52"
      width="116"
      height="52"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.1"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="88" cy="26" r="21" />
      <circle cx="88" cy="26" r="16" strokeDasharray="1 4" />
      <path d="M3 16c11-8 16 8 28 0s17 8 30 0M3 26c11-8 16 8 28 0s17 8 30 0M3 36c11-8 16 8 28 0s17 8 30 0m19-16h16v12H80V20Zm0 0 8 7 8-7" />
    </svg>
  );
}

/** Blank letter sheet and waiting fountain pen on a study desk when no updates exist. */
export function EmptyStationeryDesk({ locale }: { locale: Locale }) {
  const zh = locale === 'zh';
  return (
    <div className="journal-empty post-office-empty paper-sheet">
      <svg
        className="empty-desk-illustration ink-draw"
        viewBox="0 0 260 126"
        width="240"
        height="116"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {/* Blank stationery paper */}
        <rect x="44" y="18" width="136" height="92" rx="4" fill="currentColor" fillOpacity="0.05" />
        <line x1="62" y1="42" x2="156" y2="42" strokeOpacity="0.35" />
        <line x1="62" y1="58" x2="156" y2="58" strokeOpacity="0.35" />
        <line x1="62" y1="74" x2="134" y2="74" strokeOpacity="0.35" />
        {/* Waiting fountain pen */}
        <g transform="translate(184 30) rotate(24)">
          <path d="M0 0 L8 0 L10 54 L4 70 L-2 54 Z" fill="currentColor" fillOpacity="0.14" />
          <line x1="4" y1="56" x2="4" y2="70" />
          <circle cx="4" cy="56" r="1.4" fill="currentColor" />
        </g>
        {/* Ink bottle */}
        <rect x="198" y="76" width="28" height="28" rx="5" fill="currentColor" fillOpacity="0.1" />
        <rect x="204" y="69" width="16" height="7" rx="2" />
      </svg>
      <p>{zh ? '书桌上的空白信纸已铺好，钢笔静候下一段落笔。' : 'A blank sheet rests on the desk, fountain pen poised for the next note.'}</p>
    </div>
  );
}

export function PostcardUpdateCard({
  update,
  locale,
  expandable = true,
  children,
}: {
  update: PostUpdate;
  locale: Locale;
  expandable?: boolean;
  children?: ReactNode;
}) {
  const [unfolded, setUnfolded] = useState(false);
  const zh = locale === 'zh';
  const recordSeason = useMemo(() => detectSeason(new Date(update.createdAt)), [update.createdAt]);
  const seasonMeta = SEASON_LABELS[recordSeason];

  return (
    <article
      className={`update-card postcard-sheet season-${recordSeason} ${unfolded ? 'is-unfolded' : ''}`}
      onClick={e => {
        if (!expandable) return;
        if (e.target instanceof Element && e.target.closest('button,a,textarea,input')) return;
        setUnfolded(v => !v);
        sfxPageTurn();
      }}
    >
      <PostalMark season={recordSeason} />
      <span className={`postcard-season-badge season-${recordSeason}`} aria-hidden="true">
        <i>{seasonMeta.symbol}</i>
        <span>{zh ? `${seasonMeta.zh}日信笺` : `${seasonMeta.en} post`}</span>
      </span>
      <header>
        <strong>Eugene</strong>
        <time dateTime={update.createdAt}>{formatBeijingDate(update.createdAt, locale)}</time>
      </header>
      <p className="update-body">{update.body}</p>
      {update.updatedAt !== update.createdAt && (
        <small className="update-edited">
          {zh ? '编辑于 ' : 'Edited '}
          <time dateTime={update.updatedAt}>{formatBeijingDate(update.updatedAt, locale)}</time>
        </small>
      )}
      {expandable && (
        <footer className="postcard-footer">
          <button
            type="button"
            className="postcard-unfold-btn"
            aria-expanded={unfolded}
            onClick={() => {
              setUnfolded(v => !v);
              sfxPageTurn();
            }}
          >
            {unfolded
              ? zh
                ? '折回明信片'
                : 'Fold postcard'
              : zh
                ? '展开完整信纸'
                : 'Unfold full letter'}
          </button>
        </footer>
      )}
      {children}
    </article>
  );
}

export function TimePostOfficeTimeline({
  updates,
  locale,
  compact = false,
}: {
  updates: PostUpdate[];
  locale: Locale;
  compact?: boolean;
}) {
  const groups = useMemo(() => {
    if (compact) return [{ key: 'recent', label: '', items: updates }];
    const map = new Map<string, { key: string; label: string; items: PostUpdate[] }>();
    for (const item of updates) {
      const stamp = formatMonthStamp(item.createdAt, locale);
      const bucket = map.get(stamp.key);
      if (bucket) bucket.items.push(item);
      else map.set(stamp.key, { key: stamp.key, label: stamp.label, items: [item] });
    }
    return [...map.values()];
  }, [updates, locale, compact]);

  if (compact) {
    return (
      <div className="updates-list">
        {updates.map(u => (
          <PostcardUpdateCard key={u.id} update={u} locale={locale} expandable={false} />
        ))}
      </div>
    );
  }

  return (
    <div className="post-office-timeline">
      {groups.map(group => (
        <section key={group.key} className="postmark-month-group">
          <div className="postmark-month-badge">
            <span className="postmark-ring" aria-hidden="true">
              ✦
            </span>
            <h2>{group.label}</h2>
            <span className="postmark-count">
              {locale === 'zh' ? `${group.items.length} 封` : `${group.items.length}`}
            </span>
          </div>
          <div className="updates-list postmark-cards">
            {group.items.map(u => (
              <PostcardUpdateCard key={u.id} update={u} locale={locale} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
