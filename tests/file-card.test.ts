import { describe, expect, test } from 'vitest';
import type { Editor } from '@tiptap/core';
import { CellSelection } from '@tiptap/pm/tables';
import { TextSelection } from '@tiptap/pm/state';
import type { FileAttributes } from '../src/file-card.js';
import { CARD_LAYOUTS } from '../src/layouts.js';
import {
  excelFileCard,
  fileCard,
  plainFileCard,
  powerpointFileCard,
  table,
  wordFileCard
} from '../src/samples.js';
import { TiptapEssentials } from '../src/tiptap-essentials.js';
import { edit } from './support/edit.js';
import { nodeAttributes, selectNode } from './support/nodes.js';

const REPORT = 'https://static.example/uploads/store/report.pdf';

const FILE: FileAttributes = {
  href: REPORT,
  name: 'Annual report 2025',
  details: 'PDF · 1.2 MB',
  kind: 'pdf'
};

const selectCard = (editor: Editor) => selectNode(editor, 'fileCard');
const cardAttributes = (editor: Editor) => nodeAttributes(editor, 'fileCard');

// The cursor at the end of the body's first line.
function inFirstLine(editor: Editor) {
  editor.view.dispatch(
    editor.state.tr.setSelection(
      TextSelection.create(
        editor.state.doc,
        1 + editor.state.doc.child(0).content.size
      )
    )
  );
  return editor;
}

const kinds = (editor: Editor) =>
  editor.state.doc.content.content.map((node) => node.type.name);

describe('file card', () => {
  test('reads each sample back and writes it out as it came', () => {
    for (const sample of [
      fileCard,
      wordFileCard,
      excelFileCard,
      powerpointFileCard,
      plainFileCard
    ]) {
      expect(edit(sample).getHTML()).toBe(sample);
    }
  });

  test('reads a card linking anywhere but the host as a plain link', () => {
    for (const href of [
      'https://evil.example/x.pdf',
      '//evil.example/x.pdf',
      '/uploads/store/report.pdf'
    ]) {
      const editor = edit(fileCard.replace(REPORT, href));

      expect(cardAttributes(editor)).toBeNull();
      expect(editor.getHTML()).toContain(`href="${href}"`);
    }
  });

  test('takes any web address for a card with no host named, never one a browser runs', () => {
    const anywhere = (content: string) =>
      edit(content, TiptapEssentials.configure({}));

    expect(
      cardAttributes(
        anywhere(fileCard.replace(REPORT, 'https://elsewhere.example/x.pdf'))
      )
    ).not.toBeNull();

    for (const href of ['javascript:alert(1)', 'data:text/html,hello']) {
      const editor = anywhere(fileCard.replace(REPORT, href));

      expect(cardAttributes(editor)).toBeNull();
      expect(editor.getHTML()).not.toContain(href);
      expect(
        anywhere('<p>Text</p>').commands.insertFileCard({ ...FILE, href })
      ).toBe(false);
    }

    const given = anywhere('<p>Text</p>');
    given.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'fileCard',
          attrs: { ...FILE, href: 'javascript:alert(1)' }
        }
      ]
    });
    expect(given.getHTML()).not.toContain('javascript:');
  });

  test("pastes a card of another host as its name's plain link, its classes, width, type and size gone", () => {
    const editor = edit('<p></p>');
    const pasted = (window as { pasted?: boolean }).pasted;

    editor.view.pasteHTML(
      fileCard.replace(REPORT, 'https://evil.example/x.pdf') +
        '<img src="x" onerror="window.pasted = true">'
    );

    expect(editor.getHTML()).not.toMatch(/tiptap-|--tiptap-width|PDF ·/);
    expect(editor.getHTML()).toContain(
      'href="https://evil.example/x.pdf">Annual report 2025</a>'
    );
    expect((window as { pasted?: boolean }).pasted).toBe(pasted);
  });

  test('draws its name as text', () => {
    const name = '<img src=x onerror=alert(1)>';
    const editor = edit('<p>Text</p>');

    editor.commands.insertFileCard({ ...FILE, name });

    expect(editor.view.dom.querySelector('img')).toBeNull();
    expect(
      editor.view.dom.querySelector('.tiptap-file-card-name')?.textContent
    ).toBe(name);
  });

  test('follows nothing on a click in the editor', () => {
    const editor = edit(fileCard);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });

    editor.view.dom.querySelector('a.tiptap-file-card')!.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
  });

  test('puts a card in at the cursor, splitting the text there, centred at half its column', () => {
    const editor = edit('<p>Before after</p>');
    editor.commands.setTextSelection(8);

    expect(editor.commands.insertFileCard(FILE)).toBe(true);
    expect(editor.getHTML()).toBe(`<p>Before </p>${fileCard}<p>after</p>`);
  });

  test('puts a card in after the table, list or quote the cursor is in', () => {
    for (const holder of [
      table,
      '<ul><li><p>Item</p></li></ul>',
      '<blockquote><p>Quoted</p></blockquote>'
    ]) {
      const editor = edit(`${holder}<p>End</p>`);
      editor.commands.setTextSelection(5);

      editor.commands.insertFileCard(FILE);

      expect(kinds(editor)).toEqual([
        editor.state.doc.child(0).type.name,
        'fileCard',
        'paragraph'
      ]);
    }
  });

  test("puts a card in after a video or a table's cells selected, never in their place", () => {
    const video = edit(
      '<div data-youtube-video><iframe src="https://www.youtube.com/embed/M7lc1UVf-VE" title="A talk"></iframe></div><p>End</p>'
    );
    selectNode(video, 'youtube');

    video.commands.insertFileCard(FILE);

    expect(kinds(video)).toEqual(['youtube', 'fileCard', 'paragraph']);

    const cells = edit(`${table}<p>End</p>`);
    const cellPositions: number[] = [];
    cells.state.doc.descendants((node, pos) => {
      if (['tableCell', 'tableHeader'].includes(node.type.name)) {
        cellPositions.push(pos);
      }
    });
    cells.view.dispatch(
      cells.state.tr.setSelection(
        CellSelection.create(
          cells.state.doc,
          cellPositions[0]!,
          cellPositions.at(-1)!
        )
      )
    );

    cells.commands.insertFileCard(FILE);

    expect(kinds(cells)).toEqual(['table', 'fileCard', 'paragraph']);
    expect(cells.getHTML()).toContain('Chattogram');
  });

  test('puts no card in of a file on another host', () => {
    const editor = edit('<p>Text</p>');

    expect(
      editor.commands.insertFileCard({
        ...FILE,
        href: 'https://evil.example/x.pdf'
      })
    ).toBe(false);
    expect(cardAttributes(editor)).toBeNull();
  });

  test('turns a link alone on its line into the card of the file it links', () => {
    const editor = inFirstLine(
      edit(`<p><a href="${REPORT}">our report</a></p>`)
    );

    expect(editor.commands.setFileCard(FILE)).toBe(true);
    expect(editor.getHTML()).toBe(`${fileCard}<p></p>`);

    for (const line of [
      `<p>See <a href="${REPORT}">our report</a></p>`,
      '<p><a href="https://static.example/uploads/store/other.pdf">our report</a></p>'
    ]) {
      expect(inFirstLine(edit(line)).commands.setFileCard(FILE)).toBe(false);
    }
  });

  test('turns a card into the link of its name, opening a new tab', () => {
    const editor = selectCard(edit(fileCard));

    expect(editor.commands.unsetFileCard()).toBe(true);
    expect(cardAttributes(editor)).toBeNull();
    expect(editor.getHTML()).toMatch(
      new RegExp(
        `^<p><a target="_blank"[^>]* href="${REPORT}">Annual report 2025</a></p>`
      )
    );
    expect(editor.getHTML()).not.toContain('title=');
  });

  test('copies its file again, keeping its place', () => {
    const editor = selectCard(edit(wordFileCard));
    const replaced: FileAttributes = {
      href: 'https://static.example/uploads/store/minutes-2.pdf',
      name: 'Minutes, as approved',
      details: 'PDF · 52 KB',
      kind: 'pdf'
    };

    expect(editor.commands.refreshFileCard(replaced)).toBe(true);
    expect(cardAttributes(editor)).toMatchObject({
      ...replaced,
      layout: 'left',
      width: 33
    });

    expect(
      editor.commands.refreshFileCard({
        ...replaced,
        href: 'https://evil.example/x.pdf'
      })
    ).toBe(false);
    expect(cardAttributes(editor)).toMatchObject({ href: replaced.href });
  });

  test('sets its layout and width as a link card does', () => {
    const editor = selectCard(edit(plainFileCard));

    editor.commands.setFileCardLayout('left');
    expect(cardAttributes(editor)).toMatchObject({ layout: 'left', width: 50 });

    editor.commands.setFileCardWidth(100);
    expect(cardAttributes(editor)).toMatchObject({
      layout: 'center',
      width: null
    });

    editor.commands.deleteFileCard();
    expect(cardAttributes(editor)).toBeNull();
  });

  test('draws its layout, its width and its handles on the box holding it, never on the card', () => {
    const editor = selectCard(edit(wordFileCard));
    const card = () =>
      editor.view.dom.querySelector<HTMLElement>('a.tiptap-file-card')!;
    const box = () => card().closest<HTMLElement>('[data-resize-container]')!;

    expect(box().classList.contains('tiptap-align-left')).toBe(true);
    expect(box().style.getPropertyValue('--tiptap-width')).toBe('33%');
    expect(card().classList.contains('tiptap-align-left')).toBe(false);
    expect(card().getAttribute('style')).toBeNull();

    for (const layout of CARD_LAYOUTS) {
      editor.commands.setFileCardLayout(layout);

      expect(
        [...box().classList].filter((name) => name.startsWith('tiptap-align-'))
      ).toEqual([`tiptap-align-${layout}`]);
      expect(
        [...box().querySelectorAll('[data-resize-handle]')].map((handle) =>
          handle.getAttribute('data-resize-handle')
        )
      ).toEqual(['left', 'right']);
    }
  });

  test('draws the card again as its file is copied again', () => {
    const editor = selectCard(edit(wordFileCard));

    editor.commands.refreshFileCard({ ...FILE, name: 'Minutes, as approved' });

    expect(
      editor.view.dom.querySelector('.tiptap-file-card-name')?.textContent
    ).toBe('Minutes, as approved');
  });
});
