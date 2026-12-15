export type TelegramToken = { text: string; chars: string[]; kind: 'content' | 'small' | 'punctuation' | 'space' };
const smallWords = new Set('a an the and or but of to in on at by for as if is are was were be it its they their them with from into onto so no not that this then'.split(' '));
const smallChinese = new Set('的 地 得 了 着 过 和 与 及 或 而 但 也 都 就 才 又 还 把 被 在 于 向 从 到 为 以 是 有 这 那 啊 吗 呢 吧 么'.split(' '));
export function telegramTokens(text: string): TelegramToken[] {
  const glyphs = new Intl.Segmenter('zh', { granularity: 'grapheme' });
  const words = [...new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)].flatMap(({ segment }) => {
    // ICU can join a pronoun and particle (for example 我在); retain the pronoun
    // as content and let its grammatical particle rise in the second phase.
    const pronoun = /^([我你他她它您咱])([在的地得了着过也都就又还把被是有吗呢吧]+)$/u.exec(segment);
    return pronoun ? [pronoun[1]!, ...pronoun[2]!] : [segment];
  });
  return words.map(segment => {
    const chars = [...glyphs.segment(segment)].map(char => char.segment);
    const kind = /^\s+$/u.test(segment) ? 'space' : /^\p{P}+$/u.test(segment) ? 'punctuation'
      : smallWords.has(segment.toLowerCase()) || chars.every(char => smallChinese.has(char)) ? 'small' : 'content';
    return { text: segment, chars, kind };
  });
}
export function telegramPackedOffsets(words: { left: number; top: number; width: number; kind: TelegramToken['kind'] }[], lineLeft: number, gap: number) {
  const offsets = new Map<number, number>();
  const lines: number[][] = [];
  words.forEach((word, index) => {
    if (word.kind === 'space') return;
    const line = lines.at(-1);
    if (!line || Math.abs(words[line[0]!]!.top - word.top) > 3) lines.push([index]); else line.push(index);
  });
  for (const line of lines) {
    let packed = lineLeft;
    for (const index of line) if (words[index]!.kind === 'content') {
      offsets.set(index, packed - words[index]!.left);
      packed += words[index]!.width + gap;
    }
  }
  return { offsets, lines };
}
