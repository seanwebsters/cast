/**
 * Offline lexical embedding: feature-hashed unigrams and bigrams into 512
 * dimensions, L2-normalised. Lets semantic retrieval work end to end without a
 * provider; chunks record which model embedded them so spaces are never mixed.
 */
export const LOCAL_EMBED_MODEL = 'cast-local-hash-512';
const DIM = 512;
const STOP = new Set('a an and are as at be by for from has have in is it its of on or that the this to was were will with our we you your their they them i me my'.split(' '));

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
const stem = (w: string) => w.replace(/(ing|ed|es|s|ly)$/, '');

export function tokens(text: string) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem);
}

export function localEmbed(text: string): number[] {
  const v = new Float64Array(DIM);
  const t = tokens(text);
  const add = (f: string, w: number) => {
    const h = hash(f);
    v[h % DIM] += h & 0x80000000 ? -w : w;
  };
  t.forEach((w, i) => {
    add(w, 1);
    if (i > 0) add(`${t[i - 1]}_${w}`, 0.5);
  });
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return Array.from(v, (x) => x / n);
}
