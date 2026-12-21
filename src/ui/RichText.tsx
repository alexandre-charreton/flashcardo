/** A rich-text tree of the pack as React elements (ADR-018 §2, ADR-020 §1): readings, grammar cues, instructions and
 *  explanations. Text is always text, never HTML, and only the pack's fixed tags are made. Roles become `data-roles`,
 *  which RichText.module.css styles inside `richTextClass`. The schema caps the depth at 16. */
import * as React from 'react';
import type { RichNode, RichTag } from '../domain/richText';
import styles from './RichText.module.css';

export interface RichTextProps {
  readonly nodes: readonly RichNode[];
  /** Picture file → data URL, from the pack (R24, R38). */
  readonly images: Readonly<Record<string, string>>;
  /** A reading's typed fields; other trees have no blanks. */
  readonly renderBlank?: (n: number) => React.ReactNode;
}

/** The class of a block that holds rich text: its tables, pictures, paragraphs and roles. */
export const richTextClass = styles.rich;

/** `p` is drawn as a block `div`: a source paragraph may hold blocks, which a real `<p>` cannot. */
const ELEMENT: Readonly<Record<Exclude<RichTag, 'table' | 'hr'>, string>> = {
  div: 'div',
  p: 'div',
  span: 'span',
  h: 'h2',
  b: 'b',
  i: 'i',
  small: 'small',
  ul: 'ul',
  ol: 'ol',
  li: 'li',
  tr: 'tr',
  td: 'td',
  u: 'u',
  s: 's',
};

function renderNodes(nodes: readonly RichNode[], props: RichTextProps): React.ReactNode[] {
  return nodes.map((node, key) => renderNode(node, key, props));
}

function renderNode(node: RichNode, key: number, props: RichTextProps): React.ReactNode {
  if (typeof node === 'string') return <React.Fragment key={key}>{node}</React.Fragment>;
  switch (node.t) {
    case 'ruby':
      return (
        <ruby key={key}>
          {node.base}
          <rt>{node.rt}</rt>
        </ruby>
      );
    case 'br':
      return <br key={key} />;
    case 'blank':
      return <React.Fragment key={key}>{props.renderBlank?.(node.n) ?? null}</React.Fragment>;
    case 'img': {
      const src = props.images[node.file];
      return src === undefined ? <span key={key}>{node.alt}</span> : <img key={key} src={src} alt={node.alt} />;
    }
    case 'hr':
      return <hr key={key} />;
    default: {
      const attributes = {
        key,
        'data-roles': node.roles && node.roles.length > 0 ? node.roles.join(' ') : undefined,
        'data-tag': node.t === 'p' ? 'p' : undefined,
        colSpan: node.t === 'td' ? node.span : undefined,
      };
      const children = renderNodes(node.c, props);
      if (node.t === 'table') {
        return React.createElement('table', attributes, <tbody>{children}</tbody>);
      }
      return React.createElement(ELEMENT[node.t], attributes, ...children);
    }
  }
}

export function RichText(props: RichTextProps): React.JSX.Element {
  return <>{renderNodes(props.nodes, props)}</>;
}
