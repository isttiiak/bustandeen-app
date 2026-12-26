// A tafsir can be 78,000 characters long, and one edition has no paragraphs at all: as one `Text` a phone cannot scroll it. It
// is drawn in pieces, and only those near the screen. The words are not touched: the pieces of a paragraph, put together, are
// that paragraph, character for character.

export interface Piece {
  key: string;
  text: string;
  heading: boolean;
  /** The first piece of a paragraph. The others go on from the one before, without a gap. */
  starts: boolean;
}

/** A paragraph longer than this is drawn in pieces of about this size. */
export const PIECE_CHARS = 700;

/** The end of a Bangla sentence, with the closing marks and spaces after it. */
const DARI = /।+["'”’)\]]*\s*/g;
/** The same in Latin script: only where a space follows, so that "2.5" stays whole. */
const STOP = /[.?!]+["'”’)\]]*\s+/g;

/** Splits after sentences only; a text without any stays whole. */
export function splitLong(text: string, size = PIECE_CHARS): string[] {
  if (text.length <= size) return [text];
  const ends = [...text.matchAll(text.includes('।') ? DARI : STOP)].map(
    (m) => m.index + m[0].length
  );
  const pieces: string[] = [];
  let from = 0;
  for (const end of ends) {
    if (end - from < size || end >= text.length) continue;
    pieces.push(text.slice(from, end));
    from = end;
  }
  pieces.push(text.slice(from));
  return pieces;
}

export function tafsirPieces(text: string, headings: readonly number[]): Piece[] {
  return text.split('\n\n').flatMap((paragraph, p) =>
    splitLong(paragraph).map((piece, i) => ({
      key: `${p}:${i}`,
      text: piece,
      heading: headings.includes(p),
      starts: i === 0,
    }))
  );
}
