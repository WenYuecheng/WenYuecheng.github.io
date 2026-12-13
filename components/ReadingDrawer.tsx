'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { ArrowUpRight, Bookmark, Copy, FileText, Sparkles, X } from 'lucide-react';
import type { Paper } from '../data/reading';
import type { Locale } from '../data/site';
import { useEnvironment } from './EnvironmentProvider';
import { say } from '../lib/fx';
import { sfxPageTurn, sfxWindChime } from '../lib/sound';

function formatBibtex(paper: Paper) {
  const key = paper.id.replace(/[^a-zA-Z0-9]+/g, '');
  return `@article{${key},\n  title = {${paper.title}},\n  year = {${paper.year}},\n  url = {${paper.url}}\n}`;
}

function beijingDate(value: string, locale: Locale) {
  return new Date(value).toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-GB', {
    year: 'numeric',
    month: locale === 'zh' ? 'long' : 'short',
    day: 'numeric',
    timeZone: 'Asia/Shanghai',
  });
}

/** Compute top related papers via shared-tag count + year proximity. */
export function getRelatedPapers(target: Paper, catalog: Paper[], limit = 3): Paper[] {
  const tagSet = new Set(target.tags);
  return catalog
    .filter(item => item.id !== target.id)
    .map(item => {
      const shared = item.tags.reduce((acc, t) => acc + (tagSet.has(t) ? 1 : 0), 0);
      const yearBonus = Math.max(0, 1 - Math.abs(item.year - target.year) * 0.25);
      return { item, score: shared * 3 + yearBonus };
    })
    .filter(entry => entry.score > 0.5)
    .sort((a, b) => b.score - a.score || b.item.addedAt.localeCompare(a.item.addedAt))
    .slice(0, limit)
    .map(entry => entry.item);
}

export function ReadingDrawer({
  paper,
  allPapers,
  locale,
  saved,
  onToggleSave,
  onSelectPaper,
  onSelectTag,
  onClose,
}: {
  paper: Paper | null;
  allPapers: Paper[];
  locale: Locale;
  saved: boolean;
  onToggleSave: (id: string) => void;
  onSelectPaper: (next: Paper) => void;
  onSelectTag: (tag: string) => void;
  onClose: () => void;
}) {
  const zh = locale === 'zh';
  const { motionEnabled } = useEnvironment();
  const [inkSplash, setInkSplash] = useState<'none' | 'bib' | 'link'>('none');
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const splashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (splashTimer.current) clearTimeout(splashTimer.current);
    };
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    if (!paper) {
      delete html.dataset.drawer;
      return;
    }
    html.dataset.drawer = 'open';
    closeBtnRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      delete html.dataset.drawer;
      window.removeEventListener('keydown', onKey);
    };
  }, [paper, onClose]);

  const related = useMemo(
    () => (paper ? getRelatedPapers(paper, allPapers, 3) : []),
    [paper, allPapers],
  );

  const triggerInkFeedback = (kind: 'bib' | 'link') => {
    setInkSplash(kind);
    if (splashTimer.current) clearTimeout(splashTimer.current);
    splashTimer.current = setTimeout(() => setInkSplash('none'), 900);
  };

  const copyBib = async () => {
    if (!paper) return;
    try {
      await navigator.clipboard.writeText(formatBibtex(paper));
      triggerInkFeedback('bib');
      say(zh ? '墨迹已录 · BibTeX 引用已复制' : 'Ink recorded · BibTeX copied');
    } catch {
      say(zh ? '复制失败，请手动复制' : 'Could not copy BibTeX');
    }
  };

  const copyLink = async () => {
    if (!paper) return;
    try {
      await navigator.clipboard.writeText(`${paper.title} — ${paper.url}`);
      triggerInkFeedback('link');
      say(zh ? '墨迹已录 · 论文链接已复制' : 'Ink recorded · Link copied');
    } catch {
      say(zh ? '复制失败，请手动复制' : 'Could not copy link');
    }
  };

  return (
    <AnimatePresence>
      {paper && (
        <div
          className="reading-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reading-drawer-title"
          onMouseDown={e => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <m.aside
            key={paper.id}
            className="reading-drawer paper-sheet"
            initial={motionEnabled ? { x: 48, opacity: 0 } : false}
            animate={{ x: 0, opacity: 1 }}
            exit={motionEnabled ? { x: 48, opacity: 0 } : undefined}
            transition={{ duration: motionEnabled ? 0.28 : 0, ease: [0.22, 1, 0.36, 1] }}
          >
            <header className="reading-drawer-header">
              <span className="drawer-folio-tag">
                <Sparkles size={13} />
                {zh ? '云端藏书室 · 阅读侧笺' : 'Cloud Library · Reading Folio'}
              </span>
              <button
                ref={closeBtnRef}
                type="button"
                className="icon-button drawer-close"
                aria-label={zh ? '收起阅读侧栏' : 'Close reading drawer'}
                onClick={onClose}
              >
                <X size={18} />
              </button>
            </header>

            <div className="reading-drawer-meta">
              <span>
                {paper.paperDate ? beijingDate(paper.paperDate, locale) : paper.year}
              </span>
              <span>·</span>
              <span>{paper.year}</span>
            </div>

            <h2 id="reading-drawer-title" className="reading-drawer-title">
              {paper.title}
            </h2>

            <div className="reading-drawer-tags">
              {paper.tags.map(tag => (
                <button
                  key={tag}
                  type="button"
                  className="drawer-tag-chip"
                  onClick={() => {
                    onSelectTag(tag);
                    onClose();
                  }}
                >
                  #{tag}
                </button>
              ))}
            </div>

            <div className="reading-drawer-notes">
              <section className="drawer-note-block">
                <h3>{zh ? '中文札记' : 'Chinese Note'}</h3>
                <p>{paper.summary.zh}</p>
              </section>
              <section className="drawer-note-block">
                <h3>{zh ? '英文摘要札记' : 'English Note'}</h3>
                <p lang="en">{paper.summary.en}</p>
              </section>
            </div>

            <div className="reading-drawer-actions">
              <a
                className="button primary"
                href={paper.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {zh ? '阅读官方原文' : 'Read official source'}
                <ArrowUpRight size={16} />
              </a>

              <button
                type="button"
                className={`button secondary ${saved ? 'is-saved' : ''}`}
                aria-pressed={saved}
                onClick={() => {
                  onToggleSave(paper.id);
                  sfxWindChime();
                }}
              >
                <Bookmark size={15} />
                {saved ? (zh ? '已夹入书单' : 'In reading list') : zh ? '夹入书签' : 'Bookmark'}
              </button>
            </div>

            <div className="reading-drawer-cite">
              <div className="drawer-cite-head">
                <span>{zh ? 'BibTeX 引用笺' : 'BibTeX Citation'}</span>
                <div className="drawer-cite-btns">
                  <button
                    type="button"
                    className={`paper-bibtex ${inkSplash === 'bib' ? 'is-inked' : ''}`}
                    onClick={() => void copyBib()}
                  >
                    <FileText size={13} />
                    <span>{inkSplash === 'bib' ? (zh ? '墨迹已印' : 'Inked!') : 'BibTeX'}</span>
                    {inkSplash === 'bib' && <i className="ink-blot-splash" aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    className={`paper-copy ${inkSplash === 'link' ? 'is-inked' : ''}`}
                    onClick={() => void copyLink()}
                  >
                    <Copy size={13} />
                    <span>
                      {inkSplash === 'link' ? (zh ? '已录链接' : 'Copied!') : zh ? '复制引用' : 'Copy'}
                    </span>
                    {inkSplash === 'link' && <i className="ink-blot-splash" aria-hidden="true" />}
                  </button>
                </div>
              </div>
              <pre className="drawer-bibtex-pre">
                <code>{formatBibtex(paper)}</code>
              </pre>
            </div>

            {related.length > 0 && (
              <section className="reading-drawer-related" aria-labelledby="drawer-related-heading">
                <h3 id="drawer-related-heading">
                  {zh ? '书架关联推荐（共同主题）' : 'Related on the Shelf (Shared Topics)'}
                </h3>
                <div className="drawer-related-list">
                  {related.map(rel => (
                    <button
                      key={rel.id}
                      type="button"
                      className="drawer-related-item"
                      onClick={() => {
                        sfxPageTurn();
                        onSelectPaper(rel);
                      }}
                    >
                      <strong>{rel.title}</strong>
                      <small>
                        {rel.year} · {rel.tags.join(' / ')}
                      </small>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </m.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
