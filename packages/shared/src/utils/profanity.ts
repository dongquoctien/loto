/**
 * Masks obscene words in names with ***.
 *
 * Vietnamese diacritics change the meaning ("lồn"/"lớn", "cặc"/"các", "đụ"/"đủ"), so
 * accents are never stripped before matching. Unaccented spellings are only listed
 * when they cannot be an ordinary word.
 */
const MASK = '***';

const WORDS = new Set(
  [
    // Vietnamese, with diacritics
    'địt', 'đụ', 'lồn', 'cặc', 'buồi', 'đéo', 'đếch', 'đệch', 'đĩ', 'cứt', 'ỉa', 'nứng', 'chịch',
    'đm', 'đmm', 'đcm', 'đkm', 'đụmá', 'đụmẹ', 'địtmẹ', 'vãilồn',
    // Vietnamese abbreviations and unaccented forms
    'dit', 'ditme', 'dmm', 'dcm', 'dkm', 'dm', 'vcl', 'vkl', 'clm', 'cmm', 'loz', 'concac', 'vailon',
    // English
    'fuck', 'fck', 'shit', 'bitch', 'cunt', 'pussy', 'pusy', 'asshole', 'ashole',
  ].map((w) => w.normalize('NFC')),
);

const PHRASES = [
  ['du', 'ma'], ['du', 'me'], ['đu', 'má'], ['vai', 'lon'], ['vãi', 'lon'], ['con', 'cac'],
  ['dau', 'buoi'], ['chó', 'đẻ'], ['mẹ', 'kiếp'], ['me', 'kiep'],
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '@': 'a', $: 's', '!': 'i' };

interface Token {
  forms: string[];
  start: number;
  end: number;
}

function formsOf(raw: string): string[] {
  let word = raw.toLowerCase();
  // Only undo leetspeak inside something that is mostly a word, not in "2024" or "a1"
  if ((word.match(/\p{L}/gu)?.length ?? 0) >= 2) {
    word = word.replace(/[01345@$!]/g, (c) => LEET[c] ?? c);
  }
  const squeezed = word.replace(/(.)\1+/gu, '$1'); // "địttttt" -> "địt"
  const stretched = word.replace(/(.)\1{2,}/gu, '$1$1'); // "dmmmm" -> "dmm"
  // Very short squeezed forms are ignored so that "cmm" never turns every "cm" into a hit
  return squeezed.length >= 3 || squeezed === 'đụ' || squeezed === 'đĩ'
    ? [word, stretched, squeezed]
    : [word, stretched];
}

function tokenize(text: string): Token[] {
  return Array.from(text.matchAll(/[\p{L}\p{N}@$]+(?:![\p{L}\p{N}@$]+)*/gu), (m) => ({
    forms: formsOf(m[0]),
    start: m.index,
    end: m.index + m[0].length,
  }));
}

function findSpans(text: string): [number, number][] {
  const tokens = tokenize(text);
  const spans: [number, number][] = [];
  const is = (t: Token | undefined, word: string) => !!t?.forms.includes(word);

  tokens.forEach((t, i) => {
    if (t.forms.some((f) => WORDS.has(f))) spans.push([t.start, t.end]);
    for (const phrase of PHRASES) {
      if (phrase.every((word, k) => is(tokens[i + k], word.normalize('NFC')))) {
        spans.push([t.start, tokens[i + phrase.length - 1].end]);
      }
    }
  });

  // Letters typed apart: "đ.ị.t", "d i t"
  for (let i = 0; i < tokens.length; ) {
    let j = i;
    while (j < tokens.length && tokens[j].end - tokens[j].start === 1) j++;
    if (j - i >= 3) {
      const joined = tokens.slice(i, j).map((t) => t.forms[0]).join('');
      if (WORDS.has(joined)) spans.push([tokens[i].start, tokens[j - 1].end]);
    }
    i = Math.max(j, i + 1);
  }
  return spans.sort((a, b) => a[0] - b[0]);
}

export function containsProfanity(text: string): boolean {
  return findSpans(text.normalize('NFC')).length > 0;
}

export function maskProfanity(text: string): string {
  const source = text.normalize('NFC');
  let out = '';
  let done = 0;
  for (const [start, end] of findSpans(source)) {
    if (start < done) {
      done = Math.max(done, end); // overlapping hit, already masked
      continue;
    }
    out += source.slice(done, start) + MASK;
    done = end;
  }
  return out + source.slice(done);
}
