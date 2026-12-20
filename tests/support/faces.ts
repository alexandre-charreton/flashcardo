/** The text a face shows (a word face shows its written form). */
import type { Face } from '../../src/domain/questions';

export function faceText(face: Face): string {
  if (face.kind === 'rich') return face.nodes.map((n) => (typeof n === 'string' ? n : '')).join('');
  return face.kind === 'word' ? face.segments.map((s) => s.text).join('') : face.text;
}
