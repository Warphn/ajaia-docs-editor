/** Someone who has the document open. */
export interface Person {
  id: string;
  name: string;
}

/** Readable on both themes, with white text on top. */
const PERSON_COLORS = ['#c2410c', '#0f766e', '#7c3aed', '#be185d', '#1d4ed8', '#4d7c0f', '#a16207', '#0e7490'];

/** The same person has the same color for everyone. */
export function personColor(personId: string): string {
  const hash = [...personId].reduce((sum, character) => (sum * 31 + character.charCodeAt(0)) >>> 0, 7);
  return PERSON_COLORS[hash % PERSON_COLORS.length]!;
}

/** Everyone else in the document, once each, however many tabs they have open. */
export function otherPeople(states: ReadonlyMap<number, Record<string, unknown>>, ownId: string): Person[] {
  const peopleById = new Map<string, Person>();
  for (const state of states.values()) {
    const person = state.user as Partial<Person> | undefined;
    if (person?.id && person.name && person.id !== ownId) {
      peopleById.set(person.id, { id: person.id, name: person.name });
    }
  }
  return [...peopleById.values()].sort((first, second) => first.name.localeCompare(second.name));
}
