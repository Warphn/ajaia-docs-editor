import { Collaboration } from '@tiptap/extension-collaboration';
import { CollaborationCaret } from '@tiptap/extension-collaboration-caret';
import type { Extensions } from '@tiptap/react';
import type { UndoManager, XmlFragment } from 'yjs';
import { personColor, type Person } from './presence';

/** Replaces the editor's own content and undo history with the shared document's. */
export function createSharedContentExtension(content: XmlFragment, undoManager: UndoManager) {
  return Collaboration.configure({ fragment: content, yUndoOptions: { undoManager } });
}

/** Text cursor of someone else, with their name. */
function renderCaret(person: Partial<Person>): HTMLElement {
  const caret = document.createElement('span');
  caret.className = 'person-caret';
  caret.style.setProperty('--person-color', personColor(person.id ?? ''));
  const label = document.createElement('span');
  label.className = 'person-caret-label';
  label.textContent = person.name ?? '';
  caret.append(label);
  return caret;
}

export function createPresenceExtension(provider: unknown, ownUserId: string): Extensions[number] {
  return CollaborationCaret.configure({
    provider,
    // The server adds the name, taken from the session.
    user: { id: ownUserId },
    render: renderCaret,
    selectionRender: (person) => ({
      class: 'person-selection',
      style: `--person-color: ${personColor((person as Partial<Person>).id ?? '')}`,
    }),
  });
}
