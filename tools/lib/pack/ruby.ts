/**
 * Example-sentence HTML → ruby segments (docs/architecture.md §10.3, R49). Pure.
 *
 * `<ruby>base<rt>reading</rt></ruby>` → `{ text: base, ruby: reading }`; `<font …>` marks the target word; `<br>` is a
 * space; `<rp>` text is dropped; every other tag is dropped and its text kept.
 */
import type { RubySegment } from '../../../src/domain/items';
import { decodeEntities } from './clean';

interface Draft {
  text: string;
  ruby?: string;
  mark: boolean;
}

/** A tag (group 1 = '/', group 2 = name), another markup construct, a text run, or a bare '<' (text). */
const TOKEN = /<(\/?)([a-z][a-z0-9]*)\b[^<>]*>|<[^<>]*>|[^<]+|</gi;

function normalise(text: string): string {
  return decodeEntities(text).normalize('NFC');
}

/** Parses deck sentence HTML into ruby segments (architecture §10.3). Never returns an empty-text segment. */
export function parseRubyHtml(html: string): RubySegment[] {
  const drafts: Draft[] = [];
  let markDepth = 0;
  let ruby: { base: string; rt: string; mark: boolean } | null = null;
  let inRt = false;
  let inRp = false;

  const addText = (text: string): void => {
    if (inRp) return;
    if (ruby) {
      if (inRt) ruby.rt += text;
      else {
        ruby.base += text;
        ruby.mark ||= markDepth > 0;
      }
      return;
    }
    drafts.push({ text, mark: markDepth > 0 });
  };

  const closeRuby = (): void => {
    if (!ruby) return;
    const base = ruby.base.replace(/\s+/g, ' ').trim();
    const rt = ruby.rt.replace(/\s+/g, '');
    if (base) drafts.push({ text: base, ...(rt ? { ruby: rt } : {}), mark: ruby.mark });
    ruby = null;
    inRt = false;
    inRp = false;
  };

  for (const m of html.matchAll(TOKEN)) {
    const token = m[0];
    const name = m[2]?.toLowerCase();
    if (!token.startsWith('<') || token === '<') {
      addText(normalise(token));
      continue;
    }
    if (!name) continue; // comments, doctype and the like
    const closing = m[1] === '/';
    switch (name) {
      case 'font':
        markDepth = closing ? Math.max(0, markDepth - 1) : markDepth + 1;
        break;
      case 'ruby':
        if (closing) closeRuby();
        else {
          closeRuby();
          ruby = { base: '', rt: '', mark: markDepth > 0 };
        }
        break;
      case 'rt':
        inRt = !closing && ruby !== null;
        break;
      case 'rp':
        inRp = !closing && ruby !== null;
        break;
      case 'br':
        addText(' ');
        break;
      default:
        break;
    }
  }
  closeRuby();
  return finish(drafts);
}

/** Merges adjacent plain segments with the same mark, collapses whitespace, trims the sentence ends. */
function finish(drafts: readonly Draft[]): RubySegment[] {
  const merged: Draft[] = [];
  for (const d of drafts) {
    const last = merged[merged.length - 1];
    if (last && last.ruby === undefined && d.ruby === undefined && last.mark === d.mark) last.text += d.text;
    else merged.push({ ...d });
  }
  for (const d of merged) d.text = d.text.replace(/\s+/g, ' ');
  // Trim the sentence ends; a segment that becomes empty is dropped below, so trim through to the next one.
  for (const d of merged) {
    d.text = d.text.trimStart();
    if (d.text) break;
  }
  for (const d of [...merged].reverse()) {
    d.text = d.text.trimEnd();
    if (d.text) break;
  }
  return merged
    .filter((d) => d.text.length > 0)
    .map((d) => ({
      text: d.text,
      ...(d.ruby !== undefined ? { ruby: d.ruby } : {}),
      ...(d.mark ? { mark: true as const } : {}),
    }));
}
