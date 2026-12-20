/**
 * Rich text from the content pack (ADR-018 §2, ADR-020 §1): a node tree of fixed tags and roles that the UI renders
 * with React elements only. Pure types and constants; the pack schema checks every tree.
 */

export const RICH_TAGS = [
  'div',
  'p',
  'span',
  'h',
  'b',
  'i',
  'small',
  'ul',
  'ol',
  'li',
  'table',
  'tr',
  'td',
  'hr',
  'u',
  's',
] as const;

/** Meanings mapped from GSR classes; the UI styles them. */
export const RICH_ROLES = [
  'passage',
  'vertical',
  'glossary',
  'problem',
  'section',
  'number',
  'columns',
  'center',
  'right',
  'label',
  'emphasis',
  'example',
  'box',
  'bold',
] as const;

export type RichTag = (typeof RICH_TAGS)[number];
export type RichRole = (typeof RICH_ROLES)[number];

export type RichNode =
  | string
  | { readonly t: 'ruby'; readonly base: string; readonly rt: string }
  | { readonly t: 'br' }
  | { readonly t: 'blank'; readonly n: number }
  | { readonly t: 'img'; readonly file: string; readonly alt: string }
  | {
      readonly t: RichTag;
      readonly c: readonly RichNode[];
      readonly roles?: readonly RichRole[];
      readonly span?: number;
    };
