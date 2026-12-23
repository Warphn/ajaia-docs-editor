/** Someone who has the document open. */
export interface Person {
  id: string;
  name: string;
  /** Chosen by the server, which gives everyone in a document a different one. */
  colorIndex: number;
}

/** Readable on both themes, with white text on top. */
const PERSON_COLORS = ['#7c3aed', '#c2410c', '#0f766e', '#be185d', '#1d4ed8', '#4d7c0f', '#a16207', '#0e7490'];

export function personColor({ colorIndex = 0 }: Partial<Person>): string {
  return PERSON_COLORS[colorIndex % PERSON_COLORS.length] ?? PERSON_COLORS[0]!;
}

/** Everyone else in the document, once each, however many tabs they have open. */
export function otherPeople(states: ReadonlyMap<number, Record<string, unknown>>, ownId: string): Person[] {
  const peopleById = new Map<string, Person>();
  for (const state of states.values()) {
    const person = state.user as Partial<Person> | undefined;
    if (person?.id && person.name && person.id !== ownId) {
      peopleById.set(person.id, { id: person.id, name: person.name, colorIndex: person.colorIndex ?? 0 });
    }
  }
  return [...peopleById.values()].sort((first, second) => first.name.localeCompare(second.name));
}
