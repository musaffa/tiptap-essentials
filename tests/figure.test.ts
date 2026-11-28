import { describe, expect, test } from 'vitest';
import type { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import {
  figure,
  fullFigure,
  leftFigure,
  outsetFigure,
  rightFigure,
  table,
  wideFigure
} from '../src/samples.js';
import { edit } from './support/edit.js';
import { nodeAttributes, selectNode } from './support/nodes.js';

const SRC = 'https://static.example/uploads/store/photo-1200.jpg';
const IMAGE = { src: SRC, alt: 'Boats', width: 1200, height: 800 };

// The cursor at the end of the first figure's caption.
function inCaption(editor: Editor) {
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'figcaption') {
      editor.commands.setTextSelection(pos + 1 + node.content.size);
      return false;
    }
    return true;
  });
  return editor;
}

const selectFigure = (editor: Editor) => selectNode(editor, 'figure');
const figureAttributes = (editor: Editor) => nodeAttributes(editor, 'figure');

describe('figure', () => {
  test('reads each layout back and writes it out as it came', () => {
    for (const sample of [
      figure,
      leftFigure,
      rightFigure,
      outsetFigure,
      wideFigure,
      fullFigure
    ]) {
      expect(edit(sample).getHTML()).toBe(sample);
    }
  });

  test('reads a picture with an empty alt back and writes it out as it came', () => {
    const described = figure.replace(/alt="[^"]*"/, 'alt=""');

    expect(edit(described).getHTML()).toBe(described);
  });

  test("reads a caption's alignment back and writes it out as it came", () => {
    const aligned = figure.replace(
      '<figcaption>',
      '<figcaption style="text-align: center;">'
    );

    expect(edit(aligned).getHTML()).toBe(aligned);
  });

  test("reads another site's figure of one image, its figcaption as the caption", () => {
    const html = edit(
      `<figure class="wp-block-image"><img src="${SRC}" alt="Boats" style="width: 60%">` +
        '<figcaption>Boats at <b>dawn</b></figcaption></figure>'
    ).getHTML();

    expect(html).toBe(
      '<figure class="tiptap-figure tiptap-align-center"><img src="' +
        SRC +
        '" alt="Boats"><figcaption><span class="tiptap-figure-caption">' +
        'Boats at <strong>dawn</strong></span></figcaption></figure>'
    );
  });

  test('reads a figure of more than one image as what it holds', () => {
    const html = edit(
      `<figure><img src="${SRC}"><img src="${SRC}"><figcaption>Two</figcaption></figure>`
    ).getHTML();

    expect(html).not.toContain('<figure');
    expect(html).toContain('Two');
  });

  test('writes no figcaption for a figure with neither a caption nor a credit', () => {
    const editor = edit(wideFigure);
    selectFigure(editor).commands.unsetFigureCredit();

    expect(editor.getHTML()).not.toContain('figcaption');
  });

  test('sizes a figure at the nearest of its widths, none at its whole column', () => {
    const editor = selectFigure(edit(figure));

    editor.commands.setFigureWidth(40);
    expect(figureAttributes(editor)?.['width']).toBe(33);
    expect(editor.getHTML()).toContain('style="--tiptap-width: 33%;"');

    editor.commands.setFigureWidth(90);
    expect(figureAttributes(editor)?.['width']).toBeNull();
    expect(editor.getHTML()).not.toContain('--tiptap-width');
  });

  test('narrows a figure as wide as its column to half of it, set to one side', () => {
    const editor = selectFigure(edit(figure));

    editor.commands.setFigureLayout('left');
    expect(figureAttributes(editor)).toMatchObject({
      layout: 'left',
      width: 50
    });

    editor.commands.setFigureWidth(75);
    editor.commands.setFigureLayout('right');
    expect(figureAttributes(editor)).toMatchObject({
      layout: 'right',
      width: 75
    });

    const outset = selectFigure(edit(figure));
    outset.commands.setFigureLayout('outset-right');
    expect(figureAttributes(outset)).toMatchObject({
      layout: 'outset-right',
      width: 50
    });
  });

  test('moves a figure at one side sized to its whole column to the centre', () => {
    for (const sample of [leftFigure, rightFigure, outsetFigure]) {
      const editor = selectFigure(edit(sample));

      editor.commands.setFigureWidth(90);
      expect(figureAttributes(editor)).toMatchObject({
        layout: 'center',
        width: null
      });
    }
  });

  test('reads Wide Left, Wide Right and Outset back as written, Outset taking no width', () => {
    for (const layout of ['wide-left', 'wide-right']) {
      const sample = leftFigure.replace('tiptap-align-left', `tiptap-align-${layout}`);

      expect(edit(sample).getHTML()).toBe(sample);
    }

    const outset = selectFigure(edit(leftFigure));
    outset.commands.setFigureLayout('outset');
    expect(figureAttributes(outset)).toMatchObject({
      layout: 'outset',
      width: null
    });
    expect(outset.commands.setFigureWidth(50)).toBe(false);
  });

  test('takes no width wide or full', () => {
    const editor = selectFigure(edit(leftFigure));

    editor.commands.setFigureLayout('wide');
    expect(editor.getHTML()).toContain(
      '<figure class="tiptap-figure tiptap-align-wide"><picture>'
    );
    expect(editor.commands.setFigureWidth(50)).toBe(false);
  });

  test('takes a credit off where one of spaces alone is set', () => {
    const editor = inCaption(edit(figure));

    editor.commands.setFigureCredit('  Ann   Lee ');
    expect(editor.getHTML()).toContain(
      '<span class="tiptap-figure-credit">Ann Lee</span>'
    );

    editor.commands.setFigureCredit('   ');
    expect(editor.getHTML()).not.toContain('tiptap-figure-credit');
  });

  test("swaps the image, keeping the figure's caption and layout", () => {
    const editor = inCaption(edit(leftFigure));

    editor.commands.setFigureImage({
      src: 'https://static.example/uploads/store/other.jpg',
      alt: 'Nets'
    });

    expect(editor.getHTML()).toContain(
      '<figure class="tiptap-figure tiptap-align-left" style="--tiptap-width: 50%;">' +
        '<img src="https://static.example/uploads/store/other.jpg" alt="Nets">' +
        '<figcaption><span class="tiptap-figure-caption">The harbour at <em>dawn</em></span> ' +
        '<span class="tiptap-figure-credit">Jane Doe</span></figcaption></figure>'
    );
  });

  test('inserts a figure at the cursor, splitting the text there', () => {
    const editor = edit('<p>Before after</p>');
    editor.commands.setTextSelection(8);

    editor.commands.insertFigure({
      image: IMAGE,
      caption: 'Boats',
      credit: 'Jane'
    });

    expect(editor.getHTML()).toBe(
      '<p>Before </p><figure class="tiptap-figure tiptap-align-center">' +
        `<img src="${SRC}" alt="Boats" width="1200" height="800">` +
        '<figcaption><span class="tiptap-figure-caption">Boats</span> ' +
        '<span class="tiptap-figure-credit">Jane</span></figcaption></figure><p>after</p>'
    );
  });

  test('inserts a figure after the table, list or quote the cursor is in', () => {
    for (const holder of [
      table,
      '<ul><li><p>Item</p></li></ul>',
      '<blockquote><p>Quoted</p></blockquote>'
    ]) {
      const editor = edit(`${holder}<p>End</p>`);
      editor.commands.setTextSelection(5);

      editor.commands.insertFigure({ image: IMAGE });

      expect(
        editor.state.doc.content.content.map((node) => node.type.name)
      ).toEqual([editor.state.doc.child(0).type.name, 'figure', 'paragraph']);
    }
  });

  test('inserts a figure after a block selected whole, never in its place', () => {
    const editor = selectFigure(edit(`${figure}<p>End</p>`));

    editor.commands.insertFigure({ image: IMAGE });

    expect(
      editor.state.doc.content.content.map((node) => node.type.name)
    ).toEqual(['figure', 'figure', 'paragraph']);
    expect(editor.getHTML()).toContain('The harbour at dawn');
  });

  test("reads a figure in a table's cell, a list item or a quote out of it", () => {
    for (const holder of ['td', 'li', 'blockquote']) {
      const html = edit(
        `<${holder}>${wideFigure}</${holder}>`.replace(
          /^<td>(.*)<\/td>$/,
          '<table><tr><td>$1</td></tr></table>'
        )
      ).getHTML();

      expect(html).toMatch(/^<(div|ul|blockquote)[^]*<\/(div|ul|blockquote)><figure/);
    }
  });

  test('goes on to a paragraph after the figure on Enter in its caption', () => {
    const editor = inCaption(edit(`${figure}<p>End</p>`));

    editor.view.someProp('handleKeyDown', (handle) =>
      handle(editor.view, new KeyboardEvent('keydown', { key: 'Enter' }))
    );
    editor.commands.insertContent('Next');

    expect(editor.getHTML()).toBe(`${figure}<p>Next</p><p>End</p>`);
  });

  test('draws a credit as its text', () => {
    const editor = inCaption(edit(figure));

    editor.commands.setFigureCredit('<img src=x onerror="window.ran = true">');

    const credit = editor.view.dom.querySelector('.tiptap-figure-credit');
    expect(credit?.querySelector('img')).toBeNull();
    expect(credit?.textContent).toBe('<img src=x onerror="window.ran = true">');
  });

  test('selects the figure on Backspace at the start of its caption, and deletes it whole on the next', () => {
    const editor = edit(`<p>Before</p>${figure}<p>After</p>`);
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'figcaption') {
        editor.commands.setTextSelection(pos + 1);
        return false;
      }
      return true;
    });

    const backspace = () =>
      editor.view.someProp('handleKeyDown', (handle) =>
        handle(editor.view, new KeyboardEvent('keydown', { key: 'Backspace' }))
      );

    backspace();
    expect(editor.getHTML()).toBe(`<p>Before</p>${figure}<p>After</p>`);
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);

    backspace();
    expect(editor.getHTML()).not.toContain('figure');
  });

  test('deletes the figure selected or holding the cursor', () => {
    for (const choose of [selectFigure, inCaption]) {
      const editor = choose(edit(`<p>Before</p>${figure}<p>After</p>`));

      expect(editor.commands.deleteFigure()).toBe(true);
      expect(editor.getHTML()).toBe('<p>Before</p><p>After</p>');
    }
  });

  test('removes a figure whose picture an edit takes away, its caption and credit with it', () => {
    const editor = edit(`<p>Before</p>${figure}<p>After</p>`);
    let picture = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'figureImage') {
        picture = pos;
      }
      return picture < 0;
    });

    editor.commands.deleteRange({ from: picture, to: picture + 1 });

    expect(editor.getHTML()).toBe('<p>Before</p><p>After</p>');
  });

  test("draws a caption's alignment", () => {
    const editor = inCaption(edit(figure));

    editor.commands.setTextAlign('end');

    expect(
      editor.view.dom.querySelector<HTMLElement>('figcaption')?.style.textAlign
    ).toBe('end');
  });

  test('marks the figure selected or holding the cursor, and an empty caption', () => {
    const editor = edit(`${fullFigure}<p>End</p>`);
    const drawn = () => editor.view.dom.querySelector('.tiptap-figure');
    editor.commands.focus('end');

    expect(drawn()?.classList.contains('tiptap-cursor-figure')).toBe(false);
    expect(
      drawn()?.querySelector('.tiptap-figure-caption-empty')
    ).not.toBeNull();

    inCaption(editor);
    expect(drawn()?.classList.contains('tiptap-cursor-figure')).toBe(true);

    editor.commands.insertContent('Boats');
    expect(drawn()?.querySelector('.tiptap-figure-caption-empty')).toBeNull();
  });
});
