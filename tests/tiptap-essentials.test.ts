import { describe, expect, test } from 'vitest';
import { notes } from '../src/samples.js';
import { TiptapEssentials } from '../src/tiptap-essentials.js';
import { edit } from './support/edit.js';

describe('TiptapEssentials', () => {
  test('leaves out a part whose option is false', () => {
    const names = (options: object) =>
      edit(
        '',
        TiptapEssentials.configure(options)
      ).extensionManager.extensions.map((extension) => extension.name);

    expect(names({})).toEqual(
      expect.arrayContaining([
        'youtube',
        'table',
        'fontSize',
        'highlight',
        'blockSpacing',
        'code'
      ])
    );
    expect(names({ youtube: false })).not.toContain('youtube');
    expect(names({ highlight: false })).not.toContain('highlight');
    expect(names({ blockSpacing: false })).not.toContain('blockSpacing');
    expect(names({ tableKit: { table: false } })).not.toContain('table');
    expect(names({ textStyleKit: { fontSize: false } })).not.toContain(
      'fontSize'
    );
    expect(names({ starterKit: { code: false } })).not.toContain('code');
    expect(names({ footnotes: false })).not.toContain('footnoteReference');
  });

  test('reads notes back and writes them out as they came', () => {
    expect(edit(notes).getHTML()).toBe(notes);
  });

  test('leaves Tab to move the focus from the text before the notes', () => {
    const editor = edit(notes);
    const tab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true
    });

    editor.commands.setTextSelection(3);
    editor.view.dom.dispatchEvent(tab);

    expect(tab.defaultPrevented).toBe(false);
    expect(editor.isActive('footnote')).toBe(false);
  });

  test('keeps notes where figures and cards are left out', () => {
    const editor = edit(
      notes,
      TiptapEssentials.configure({ figure: false, linkCard: false })
    );

    expect(editor.getHTML()).toBe(notes);
  });
});
