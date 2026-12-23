import { personColor, type Person } from '../live/presence';
import { initialsOf } from './Avatar';

const CIRCLE_CLASSES =
  'inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-sheet text-[10px] font-semibold';

/** Who else has the document open, in the color of their text cursor. */
export function PeopleHere({ people, maxShown }: { people: readonly Person[]; maxShown: number }) {
  if (people.length === 0) {
    return null;
  }
  const hiddenPeople = people.slice(maxShown);
  return (
    <ul aria-label="Also in this document" className="flex shrink-0 -space-x-2">
      {people.slice(0, maxShown).map((person) => (
        <li key={person.id} title={person.name}>
          <span aria-hidden="true" className={`${CIRCLE_CLASSES} text-white`} style={{ backgroundColor: personColor(person) }}>
            {initialsOf(person.name)}
          </span>
          <span className="sr-only">{person.name}</span>
        </li>
      ))}
      {hiddenPeople.length > 0 && (
        <li title={hiddenPeople.map(({ name }) => name).join(', ')}>
          <span className={`${CIRCLE_CLASSES} bg-canvas text-ink-muted`}>+{hiddenPeople.length}</span>
        </li>
      )}
    </ul>
  );
}
