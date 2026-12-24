function commonPrefixLength(first: string, second: string): number {
  let length = 0;
  while (length < first.length && length < second.length && first[length] === second[length]) {
    length += 1;
  }
  return length;
}

/** Where someone's caret goes when another person changes the text around it. */
export function caretAfterChange(caret: number, previousText: string, nextText: string): number {
  const changeStart = commonPrefixLength(previousText, nextText);
  if (caret <= changeStart) {
    return caret;
  }
  return Math.max(changeStart, caret + nextText.length - previousText.length);
}
