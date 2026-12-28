import { readFileSync } from 'fs';
import { join } from 'path';

// AGENTS.md is the one set of rules for every AI agent. Code comments cite its rules by number
// ("CLAUDE.md rule 5"), so the numbers must keep their meaning.
const read = (file: string) => readFileSync(join(__dirname, '../..', file), 'utf8');

describe('rules for AI agents', () => {
  it('CLAUDE.md and GEMINI.md only import AGENTS.md', () => {
    expect(read('CLAUDE.md').trim()).toBe('@AGENTS.md');
    expect(read('GEMINI.md').trim()).toBe('@./AGENTS.md');
  });

  it.each([
    [2, 'Quran text is verbatim'],
    [3, 'No religious content from a model'],
    [4, 'calculation needs a named method'],
    [5, 'no single "today"'],
    [6, 'exact location never leaves'],
    [7, 'Rayhanah (cycle) data never goes'],
    [8, 'remote push'],
    [9, 'production API'],
    [11, 'Never commit secrets'],
  ])('rule %i is still about: %s', (number, text) => {
    const line = read('AGENTS.md')
      .split('\n')
      .find((l) => l.startsWith(`${number}. **`) && l.includes(text));
    expect(line).toBeDefined();
  });
});
