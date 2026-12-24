import { useState } from 'react';
import { caretAfterChange } from './shared-caret';

const PEOPLE = [
  { name: 'Alice', color: '#7a3ff2' },
  { name: 'Bob', color: '#c2410c' },
] as const;
const STARTING_TEXT =
  'We accept the order first and charge it later. If the provider is down, the order waits in the queue and nobody has to try again.';
const STARTING_CARETS = [46, 129] as const;

/** Two windows on the same paragraph. Each one shows where the other person is. */
export function SharedParagraph() {
  const [text, setText] = useState(STARTING_TEXT);
  const [carets, setCarets] = useState<readonly number[]>(STARTING_CARETS);

  function changeText(writerIndex: number, field: HTMLTextAreaElement) {
    setText(field.value);
    setCarets(
      carets.map((caret, personIndex) =>
        personIndex === writerIndex ? field.selectionStart : caretAfterChange(caret, text, field.value),
      ),
    );
  }

  function moveCaret(personIndex: number, position: number) {
    setCarets((current) => current.map((caret, index) => (index === personIndex ? position : caret)));
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {PEOPLE.map((person, personIndex) => {
        const otherIndex = 1 - personIndex;
        const other = PEOPLE[otherIndex]!;
        return (
          <label key={person.name} className="shared-window">
            <span className="shared-window-bar">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: person.color }} aria-hidden="true" />
              {person.name}’s window
            </span>
            <span className="shared-window-page">
              <span aria-hidden="true" className="shared-window-mirror">
                {text.slice(0, carets[otherIndex])}
                <span className="person-caret" style={{ '--person-color': other.color } as React.CSSProperties}>
                  <span className="person-caret-label">{other.name}</span>
                </span>
                {text.slice(carets[otherIndex])}
              </span>
              <textarea
                value={text}
                spellCheck={false}
                maxLength={260}
                onChange={(event) => changeText(personIndex, event.target)}
                onSelect={(event) => moveCaret(personIndex, event.currentTarget.selectionStart)}
              />
            </span>
          </label>
        );
      })}
    </div>
  );
}
