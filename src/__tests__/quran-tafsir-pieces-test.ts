import { PIECE_CHARS, splitLong, tafsirPieces } from '@/features/quran/logic/tafsirPieces';

// A long tafsir is drawn in pieces. No word may be lost, added or moved. The texts are made up.

const bangla = (n: number) =>
  Array.from({ length: n }, (_, i) => `নমুনা বাক্য ${i}, শুধু মাপ দেখার জন্য লেখা।`).join(' ');

describe('the pieces of a long text', () => {
  it('are, put together, 78,000 characters of one paragraph, each beginning after a full stop', () => {
    const text = bangla(2000);
    expect(text.length).toBeGreaterThan(78_000);
    const pieces = splitLong(text);
    expect(pieces.join('')).toBe(text);
    expect(Math.max(...pieces.map((p) => p.length))).toBeLessThan(PIECE_CHARS * 2);
    pieces.slice(0, -1).forEach((p) => expect(p).toMatch(/।\s*$/));
  });

  it('keep a closing mark and a double stop with their sentence', () => {
    const text = 'এক “দুই।” তিন।। চার (পাঁচ।) ছয়।';
    expect(splitLong(text, 3)).toEqual(['এক “দুই।” ', 'তিন।। ', 'চার (পাঁচ।) ', 'ছয়।']);
  });

  it('in English begin where a sentence ended, never inside a number', () => {
    const text = 'One is 2.5 of it. Two? “Three.” Four';
    expect(splitLong(text, 3)).toEqual(['One is 2.5 of it. ', 'Two? ', '“Three.” ', 'Four']);
  });

  it('leave a short text, and one without a full stop, whole', () => {
    expect(splitLong('Paragraph one.')).toEqual(['Paragraph one.']);
    const endless = 'word '.repeat(1000);
    expect(splitLong(endless)).toEqual([endless]);
  });

  it('keep the paragraphs, the line breaks in them and the headings', () => {
    const text = `Heading\n\nFirst\nsecond line\n\n${bangla(60)}`;
    const pieces = tafsirPieces(text, [0]);
    expect(pieces.filter((p) => p.heading).map((p) => p.text)).toEqual(['Heading']);
    expect(pieces[1]).toMatchObject({ text: 'First\nsecond line', starts: true });
    expect(pieces.length).toBeGreaterThan(3);
    expect(new Set(pieces.map((p) => p.key)).size).toBe(pieces.length);
    const again = pieces.map((p, i) => (p.starts && i > 0 ? '\n\n' : '') + p.text).join('');
    expect(again).toBe(text);
  });
});
