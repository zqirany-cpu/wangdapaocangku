import assert from 'node:assert/strict';
import test from 'node:test';
import { telegramPackedOffsets, telegramTokens } from '../src/lib/telegram-text.ts';

test('Telegram separates content, function words and Chinese/English punctuation without losing paragraphs or combined glyphs', () => {
  const source = '09:30 the tide is out, boats!\n\n我在广州的工作室，记录山野。\n一起看👨‍👩‍👧‍👦与é。';
  const tokens = telegramTokens(source);
  assert.equal(tokens.map(token => token.text).join(''), source);
  assert.equal(tokens.flatMap(token => token.chars).join(''), source);
  assert(tokens.some(token => token.text === 'the' && token.kind === 'small'));
  assert(tokens.some(token => token.text === '在' && token.kind === 'small'));
  assert(tokens.some(token => token.text === '的' && token.kind === 'small'));
  assert(tokens.some(token => token.text === 'tide' && token.kind === 'content'));
  for (const mark of [',', '!', '，', '。']) assert(tokens.some(token => token.text === mark && token.kind === 'punctuation'));
  assert(tokens.some(token => token.chars.includes('👨‍👩‍👧‍👦')));
  assert(tokens.some(token => token.chars.includes('é')));
});
test('Telegram packs only content words within measured visual lines while reserving final text geometry', () => {
  const words = [
    { left: 100, top: 10, width: 12, kind: 'small' as const },
    { left: 116, top: 10, width: 40, kind: 'content' as const },
    { left: 158, top: 10, width: 5, kind: 'punctuation' as const },
    { left: 170, top: 10, width: 20, kind: 'small' as const },
    { left: 194, top: 10, width: 30, kind: 'content' as const },
    { left: 100, top: 40, width: 22, kind: 'small' as const },
    { left: 126, top: 40, width: 50, kind: 'content' as const }
  ];
  const before = structuredClone(words);
  const { offsets, lines } = telegramPackedOffsets(words, 100, 4);
  assert.deepEqual(lines, [[0, 1, 2, 3, 4], [5, 6]]);
  assert.equal(offsets.get(1), -16);
  assert.equal(offsets.get(4), -50);
  assert.equal(offsets.get(6), -26);
  assert.equal(offsets.has(0), false); assert.equal(offsets.has(2), false);
  assert.deepEqual(words, before);
  assert.deepEqual(telegramPackedOffsets([], 0, 4), { offsets: new Map(), lines: [] });
});
