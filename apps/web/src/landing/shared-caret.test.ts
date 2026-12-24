import { describe, expect, it } from 'vitest';
import { caretAfterChange } from './shared-caret';

describe('caretAfterChange', () => {
  it('stays when the text changes after it', () => {
    expect(caretAfterChange(3, 'one two', 'one two three')).toBe(3);
  });

  it('follows its word when text is typed before it', () => {
    expect(caretAfterChange(7, 'one two', 'one and two')).toBe(11);
  });

  it('follows its word when text is deleted before it', () => {
    expect(caretAfterChange(11, 'one and two', 'one two')).toBe(7);
  });

  it('goes to where the change starts when its own word is deleted', () => {
    expect(caretAfterChange(5, 'one two', 'one')).toBe(3);
  });
});
