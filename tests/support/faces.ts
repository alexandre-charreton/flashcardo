/** The text a face shows (a word face shows its written form). */
import type { Face } from '../../src/domain/questions';

export const faceText = (face: Face): string =>
  face.kind === 'word' ? face.segments.map((s) => s.text).join('') : face.text;
