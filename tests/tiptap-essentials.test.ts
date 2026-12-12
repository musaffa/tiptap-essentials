import { describe, expect, test } from 'vitest';
import { divider, notes, video } from '../src/samples.js';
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
        'mediaCard',
        'table',
        'fontSize',
        'highlight',
        'blockSpacing',
        'code'
      ])
    );
    expect(names({ mediaCard: false })).not.toContain('mediaCard');
    expect(names({ highlight: false })).not.toContain('highlight');
    expect(names({ blockSpacing: false })).not.toContain('blockSpacing');
    expect(names({ tableKit: { table: false } })).not.toContain('table');
    expect(names({ textStyleKit: { fontSize: false } })).not.toContain(
      'fontSize'
    );
    expect(names({ starterKit: { code: false } })).not.toContain('code');
    expect(names({ footnotes: false })).not.toContain('footnoteReference');
  });

  test('drags figures, galleries and cards into place where any of them is, and nowhere else', () => {
    const names = (options: object) =>
      edit(
        '',
        TiptapEssentials.configure(options)
      ).extensionManager.extensions.map((extension) => extension.name);

    expect(names({})).toContain('dragToPlace');
    expect(names({ figure: false, fileCard: false })).toContain('dragToPlace');
    expect(
      names({ figure: false, linkCard: false, fileCard: false })
    ).toContain('dragToPlace');
    expect(
      names({
        figure: false,
        linkCard: false,
        fileCard: false,
        mediaCard: false
      })
    ).not.toContain('dragToPlace');
    expect(names({ dragToPlace: false })).not.toContain('dragToPlace');
  });

  test("puts a media card in at the body's level where figures and the other cards are left out", () => {
    const editor = edit(
      '<p>Text</p>',
      TiptapEssentials.configure({
        figure: false,
        linkCard: false,
        fileCard: false
      })
    );

    editor.commands.insertMediaCard({
      kind: 'youtube',
      href: 'https://www.youtube.com/watch?v=M7lc1UVf-VE&t=90',
      title: 'A talk'
    });

    expect(editor.getHTML()).toBe(`${video}<p>Text</p>`);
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

  test('shows its placeholder in an empty body', () => {
    const editor = edit(
      '<p></p>',
      TiptapEssentials.configure({ placeholder: { placeholder: 'Start writing…' } })
    );

    expect(
      editor.view.dom.querySelector('p')?.getAttribute('data-placeholder')
    ).toBe('Start writing…');
  });

  test('counts words as a reader does, in Bangla as in English', () => {
    const editor = edit('<p>আমার সোনার বাংলা — and English, too.</p><p>One more.</p>');

    expect(editor.storage.characterCount.words()).toBe(8);
  });

  test('reads a divider back and writes it out as it came, aligned as it was', () => {
    expect(edit(divider).getHTML()).toBe(divider);
  });

  test('carries a copied reference’s note in the copy', () => {
    const editor = edit(notes);
    editor.commands.setTextSelection({ from: 1, to: 30 });
    const copied = new Map<string, string>();
    const copy = new Event('copy', { bubbles: true, cancelable: true });
    Object.defineProperty(copy, 'clipboardData', {
      value: {
        clearData: () => copied.clear(),
        setData: (type: string, value: string) => copied.set(type, value)
      }
    });
    editor.view.dom.dispatchEvent(copy);

    expect(copied.get('text/html')).toContain('<ol class="footnotes">');
    expect(copied.get('text/html')).toContain('On 28 November 2026.');
    expect(copied.get('text/html')).not.toContain('As the port authority');
  });
});
