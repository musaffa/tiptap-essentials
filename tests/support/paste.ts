import type { Editor } from '@tiptap/core';

/**
 * A paste whose clipboard holds text alone, as a Copy button or a text editor
 * leaves it: the view's own pasteText pastes as Shift+Ctrl+V does, which asks
 * for the text as it is.
 */
export function pasteText(editor: Editor, text: string) {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: {
      types: ['text/plain'],
      getData: (type: string) => (type === 'text/plain' ? text : '')
    }
  });
  editor.view.dom.dispatchEvent(event);
  return editor;
}
