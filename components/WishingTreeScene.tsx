'use client';
import { useId, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';
import { content, type Locale } from '../data/site';
import { useEnvironment } from './EnvironmentProvider';
import { sfxPageTurn, sfxWindChime } from '../lib/sound';

export type WallNoteItem = {
  id: string;
  name: string;
  message: string;
  createdAt: string;
  status?: 'pending' | 'approved' | 'rejected';
};

const TREE_BRANCH_KINDS: ('tag' | 'letter' | 'note')[] = [
  'tag',
  'letter',
  'note',
  'tag',
  'letter',
  'note',
  'tag',
  'letter',
  'note',
  'letter',
  'tag',
  'note',
];

function formatNoteAuthor(name: string, locale: Locale) {
  return name === 'A visitor' || name === 'Anonymous'
    ? content[locale].guestbook.anonymous
    : name;
}

function formatNoteDate(createdAt: string, locale: Locale) {
  return new Date(createdAt).toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Shanghai',
  });
}

function HangingOrPinnedNote({
  note,
  index,
  locale,
  treeMode,
  onOpenModal,
}: {
  note: WallNoteItem;
  index: number;
  locale: Locale;
  treeMode: boolean;
  onOpenModal: (note: WallNoteItem) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const bodyId = useId();
  const zh = locale === 'zh';
  const long = note.message.length > 180 || note.message.split('\n').length > 6;
  const kind = TREE_BRANCH_KINDS[index % TREE_BRANCH_KINDS.length];
  const rope = 26 + ((index * 11) % 24);
  const sway = (index % 2 === 0 ? 1 : -1) * (1.4 + (index % 3) * 0.45);

  return (
    <article
      className={`pinned-note color-${index % 4} ${treeMode ? `wishing-hanging-item kind-${kind}` : ''}`}
      style={
        {
          '--rope-h': `${rope}px`,
          '--sway-deg': `${sway}deg`,
          '--sway-delay': `${index * -0.85}s`,
        } as React.CSSProperties
      }
      onClick={e => {
        if (e.target instanceof Element && e.target.closest('button')) return;
        onOpenModal(note);
      }}
    >
      {treeMode && <span className="wishing-cord" aria-hidden="true" />}
      <span className={`note-pin ${treeMode ? 'wishing-eyelet' : ''}`} />
      <p id={bodyId} className={long && !expanded ? 'note-preview' : undefined}>
        {note.message}
      </p>
      {long && (
        <button
          type="button"
          className="note-expand"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={() => setExpanded(v => !v)}
        >
          {expanded ? (zh ? '收起' : 'Show less') : zh ? '展开全文' : 'Read full note'}
        </button>
      )}
      <footer>
        <strong>{formatNoteAuthor(note.name, locale)}</strong>
        <time dateTime={note.createdAt}>{formatNoteDate(note.createdAt, locale)}</time>
      </footer>
    </article>
  );
}

/** Interactive Starlight Wishing Tree Stage where approved notes hang as tags, folded notes & letters. */
export function WishingTreeStage({
  notes,
  locale,
  mode,
  onInviteWrite,
}: {
  notes: WallNoteItem[];
  locale: Locale;
  mode: 'tree' | 'list';
  onInviteWrite: () => void;
}) {
  const zh = locale === 'zh';
  const { motionEnabled } = useEnvironment();
  const [selected, setSelected] = useState<WallNoteItem | null>(null);

  if (notes.length === 0) {
    return (
      <div className="wishing-empty-stage">
        <p className="glass wall-empty">
          {zh ? '风把纸页轻轻翻开，等待第一张留言。' : 'A quiet page, waiting for its first note.'}
        </p>
        <button
          type="button"
          className="blank-wishing-tag"
          onClick={() => {
            sfxWindChime();
            onInviteWrite();
          }}
        >
          <span className="wishing-tag-cord" aria-hidden="true" />
          <span className="wishing-tag-hole" aria-hidden="true" />
          <strong>{zh ? '空白祈愿签' : 'Blank Wishing Tag'}</strong>
          <small>{zh ? '轻点写下第一句问候 ✦' : 'Tap to hang the first note ✦'}</small>
        </button>
      </div>
    );
  }

  return (
    <>
      <div
        className={`notes-wall approved-wall ${mode === 'tree' ? 'wishing-tree-canopy' : ''}`}
        data-view={mode}
      >
        {mode === 'tree' && (
          <svg
            className="wishing-boughs-svg"
            viewBox="0 0 1100 540"
            fill="none"
            aria-hidden="true"
            preserveAspectRatio="none"
          >
            <path
              d="M1100 22 C 870 6, 690 42, 460 32 C 290 22, 165 48, 25 38"
              stroke="currentColor"
              strokeWidth="4.2"
              strokeLinecap="round"
              opacity="0.32"
            />
            <path
              d="M1100 218 C 900 192, 710 228, 480 214 C 330 206, 200 230, 65 220"
              stroke="currentColor"
              strokeWidth="3.2"
              strokeLinecap="round"
              opacity="0.26"
            />
            <path
              d="M1100 404 C 880 382, 680 410, 460 398 C 320 392, 205 408, 95 402"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.22"
            />
          </svg>
        )}

        {notes.map((note, index) => (
          <HangingOrPinnedNote
            key={note.id}
            note={note}
            index={index}
            locale={locale}
            treeMode={mode === 'tree'}
            onOpenModal={item => {
              if (mode === 'tree') sfxWindChime();
              else sfxPageTurn();
              setSelected(item);
            }}
          />
        ))}
      </div>

      <AnimatePresence>
        {selected && (
          <div
            className="wishing-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={zh ? '阅读祈愿纸笺' : 'Read wishing note'}
            onMouseDown={e => {
              if (e.target === e.currentTarget) setSelected(null);
            }}
          >
            <m.div
              className="wishing-modal-sheet paper-sheet"
              initial={motionEnabled ? { opacity: 0, scale: 0.94, y: 12 } : false}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={motionEnabled ? { opacity: 0, scale: 0.95, y: 8 } : undefined}
              transition={{ duration: motionEnabled ? 0.22 : 0 }}
            >
              <header className="wishing-modal-head">
                <span>
                  <Sparkles size={14} /> {zh ? '星光树下的来信' : 'Note under the Starlight Tree'}
                </span>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={zh ? '关闭纸笺' : 'Close note'}
                  onClick={() => setSelected(null)}
                >
                  <X size={17} />
                </button>
              </header>
              <p className="wishing-modal-body">{selected.message}</p>
              <footer className="wishing-modal-foot">
                <strong>{formatNoteAuthor(selected.name, locale)}</strong>
                <time dateTime={selected.createdAt}>
                  {formatNoteDate(selected.createdAt, locale)}
                </time>
              </footer>
            </m.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
