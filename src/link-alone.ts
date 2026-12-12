import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { Selection } from '@tiptap/pm/state';

/**
 * The URL of the one link a line holds alone, whatever its words: none for a
 * line holding anything beside it.
 */
export function soleLinkIn(line: ProseMirrorNode) {
  if (line.type.name !== 'paragraph' || line.childCount === 0) {
    return null;
  }

  const hrefs = new Set<unknown>();
  line.forEach((child) => {
    hrefs.add(
      child.marks.find((mark) => mark.type.name === 'link')?.attrs['href'] ??
        null
    );
  });

  const [href] = hrefs;
  return hrefs.size === 1 && typeof href === 'string' ? href : null;
}

/**
 * The line holding the cursor at the body's level, where it holds a link
 * alone, whatever its words: a line a card can be made of in its place.
 */
export function linkAloneAt(selection: Selection) {
  const { $from, empty } = selection;

  if (!empty || $from.depth !== 1) {
    return null;
  }

  const line = $from.parent;
  const href = soleLinkIn(line);

  return href === null ? null : { pos: $from.before(1), node: line, href };
}
