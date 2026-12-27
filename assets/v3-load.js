// Sposób liczenia zapisanego ciężaru, odczytany z notatki serii. Baza ma tylko kilogramy.
// Niczego nie przelicza: mówi jedynie, czy dwie liczby znaczą to samo.
const amount = '(?<value>\\d+(?:[.,]\\d+)?)\\s*kg(?!\\p{L})';
const total = '(?:łącznie|razem|w sumie)';
const words = { dwa: '2', dwie: '2', dwoma: '2' };
const rules = [
  // „2 × 14 kg” i „2 hantle po 14 kg” to ciężar jednego hantla.
  [`(?<![\\d.,])(?<count>\\d+)\\s*[×x*]\\s*${amount}`, ({ count }) => `each:${count}:hant`],
  [`(?:(?<count>\\d+|dwa|dwie|dwoma)\\s+)?(?:(?<tool>\\p{L}+)\\s+)?po\\s+${amount}`,
    ({ count, tool = 'hantle' }) => count ? `each:${words[count] ?? count}:${tool.slice(0, 4)}` : 'unclear'],
  [`${amount}\\s+na\\s+(?:(?:jedn|każd)\\p{L}+\\s+)?(?<side>ręk|stron|nog|hant|kettl)`, ({ side }) => `side:${side}`],
  [`${amount}\\s+${total}|${total}\\s+${amount.replace('value', 'after')}`, () => 'total'],
  [`(?:\\+|dodatkowo|dociążenie)\\s*${amount}`, () => 'added'],
].map(([pattern, name]) => [new RegExp(pattern, 'gu'), name]);
const alwaysUnclear = /ciężar w planie|pomoc\p{L}*\s+\d|odciąż/u;
const hints = /hant|kettl|odważnik|sztangiel|łączn|razem|w sumie|dodatkow|dociąż|mas[ayąę] (?:własn|ciała)|gum[ayąęo]|(?:jedn|każd)\p{L}+\s+(?:ręk|stron|nog)|na\s+(?:ręk|stron|nog)/u;

// null: notatka nie mówi o sposobie liczenia. 'unclear': mówi, ale niejednoznacznie albo o innej liczbie.
export function loadBasis({ load_kg: load, reported_notes: notes }) {
  // „6 powt. na nogę” dotyczy powtórzeń, nie ciężaru.
  const note = String(notes ?? '').toLowerCase().replace(/\d+(?:[.,]\d+)?\s*(?:powt\S*|s)\s+na\s+\p{L}+/gu, ' ');
  const found = new Set();
  let mismatch = alwaysUnclear.test(note);
  for (const [pattern, name] of rules) {
    for (const { groups } of note.matchAll(pattern)) {
      const basis = name(groups);
      if (Number((groups.value ?? groups.after).replace(',', '.')) === Number(load)) found.add(basis);
      else if (basis !== 'added') mismatch = true;
    }
  }
  if (found.size === 1 && !mismatch) return [...found][0];
  return found.size || mismatch || hints.test(note) ? 'unclear' : null;
}

const sides = { ręk: 'na rękę', stron: 'na stronę', nog: 'na nogę', hant: 'na hantel', kettl: 'na kettlebell' };

// Podpis przy liczbie tylko wtedy, gdy notatka mówi jednoznacznie, czego dotyczy ciężar.
export function basisLabel(set) {
  if (set.load_kg == null || set.load_kg === '') return '';
  const [kind, side] = (loadBasis(set) ?? '').split(':');
  if (kind === 'total') return 'łącznie';
  if (kind === 'added') return 'dodatkowo';
  if (kind === 'side') return sides[side];
  // „2 × 14 kg” nie mówi, co to za sprzęt.
  return kind !== 'each' ? '' : /hant/i.test(set.reported_notes) ? sides.hant : /kett/i.test(set.reported_notes) ? sides.kettl : 'na sztukę';
}

// Porównywalne są dwa zapisy o tym samym sposobie liczenia albo dwa zapisy bez żadnej informacji o nim.
export function sameBasis(a, b) {
  const basis = loadBasis(a);
  return basis !== 'unclear' && basis === loadBasis(b);
}
