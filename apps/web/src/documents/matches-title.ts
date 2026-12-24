/** Lower case and without accents, so "reuniao" finds "Reunião". */
const simplify = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Whether every word of the search appears somewhere in the title. */
export function matchesTitle(title: string, search: string): boolean {
  const simpleTitle = simplify(title);
  return simplify(search)
    .split(/\s+/)
    .every((word) => simpleTitle.includes(word));
}
