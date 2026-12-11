import { describe, expect, test } from 'vitest';
import type { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import {
  landBlock,
  layoutNear,
  layoutsToTry,
  placeNear,
  placesBetweenBlocks,
  type LayoutAtHand
} from '../src/drag-to-place.js';
import { placementOf } from '../src/layouts.js';
import { fileCard, figure, gallery, notes, table } from '../src/samples.js';
import { edit } from './support/edit.js';
import { nodeAttributes, selectNode } from './support/nodes.js';

// The body's blocks in order: a paragraph by its text, any other by its name.
function blocks(editor: Editor) {
  return editor.state.doc.children.map((block) =>
    block.type.name === 'paragraph' ? block.textContent : block.type.name
  );
}

function press(editor: Editor, key: string) {
  editor.view.dom.dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      altKey: true,
      bubbles: true,
      cancelable: true
    })
  );
}

// Where the `nth` node of a type stands in the body, counting from 0.
function posOf(editor: Editor, type: string, nth = 0) {
  const found: number[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === type) {
      found.push(pos);
    }
  });
  return found[nth]!;
}

// The body's first block of a type, where it stands.
function blockAt(editor: Editor, type: string) {
  let found: {
    pos: number;
    node: NonNullable<ReturnType<Editor['state']['doc']['nodeAt']>>;
  } | null = null;
  editor.state.doc.forEach((node, pos) => {
    if (!found && node.type.name === type) {
      found = { pos, node };
    }
  });
  return found!;
}

// A block's box at a layout, across an editor whose column is 600px wide and
// whose page reaches 100px past it outset and 300px past it wide, as the page
// lays a block as wide as its column out at the centre and half as wide at a
// side.
const COLUMN_BOXES: LayoutAtHand[] = [
  ['center', null, 0, 600],
  ['left', 50, 0, 300],
  ['right', 50, 300, 600],
  ['outset-left', 50, -100, 200],
  ['outset-right', 50, 400, 700],
  ['wide-left', 50, -300, 0],
  ['wide-right', 50, 600, 900]
].map(([layout, width, left, right]) => ({
  layout: layout as string,
  width: width as number | null,
  left: left as number,
  right: right as number,
  spacing: { marginTop: 0, marginBottom: 0, clear: 'none', floats: false }
}));

describe('moveBlockUp and moveBlockDown', () => {
  test('move a figure, a gallery and a card past the block before or after it, from Alt+↑ and Alt+↓ too, each in one step to undo', () => {
    for (const [sample, type] of [
      [figure, 'figure'],
      [gallery, 'gallery'],
      [fileCard, 'fileCard']
    ] as const) {
      const editor = selectNode(
        edit(`<p>One</p>${sample}<p>Two</p><p>Three</p>`),
        type
      );

      press(editor, 'ArrowDown');

      expect(blocks(editor)).toEqual(['One', 'Two', type, 'Three']);

      expect(editor.commands.moveBlockUp()).toBe(true);
      expect(blocks(editor)).toEqual(['One', type, 'Two', 'Three']);
      expect(editor.state.selection).toBeInstanceOf(NodeSelection);
      expect((editor.state.selection as NodeSelection).node.type.name).toBe(
        type
      );

      press(editor, 'ArrowUp');

      expect(blocks(editor)).toEqual([type, 'One', 'Two', 'Three']);

      expect(editor.commands.moveBlockDown()).toBe(true);
      expect(blocks(editor)).toEqual(['One', type, 'Two', 'Three']);

      editor.commands.undo();

      expect(blocks(editor)).toEqual([type, 'One', 'Two', 'Three']);
    }
  });

  test('move the block whose caption or image holds the selection, which stays where it was, while Alt+↑ and Alt+↓ move only a block selected whole', () => {
    const inCaption = edit(`<p>One</p>${figure}<p>Two</p><p>Three</p>`);
    inCaption.commands.setTextSelection(posOf(inCaption, 'figcaption') + 4);

    press(inCaption, 'ArrowDown');

    expect(blocks(inCaption)).toEqual(['One', 'figure', 'Two', 'Three']);

    expect(inCaption.commands.moveBlockDown()).toBe(true);
    expect(blocks(inCaption)).toEqual(['One', 'Two', 'figure', 'Three']);

    const { $from, empty } = inCaption.state.selection;

    expect([$from.parent.type.name, $from.parentOffset, empty]).toEqual([
      'figcaption',
      3,
      true
    ]);

    const onImage = edit(`<p>One</p>${gallery}<p>Two</p>`);
    onImage.commands.setNodeSelection(posOf(onImage, 'galleryImage', 1));

    expect(onImage.commands.moveBlockUp()).toBe(true);
    expect(blocks(onImage)).toEqual(['gallery', 'One', 'Two']);

    const image = onImage.state.selection as NodeSelection;

    expect([image.node.type.name, image.$from.index()]).toEqual([
      'galleryImage',
      1
    ]);
  });

  test("refuse at the body's start, at its end, before its notes, and for a block no layout places", () => {
    const atStart = selectNode(edit(`${figure}<p>One</p>`), 'figure');
    const atEnd = selectNode(edit(`<p>One</p>${figure}`), 'figure');
    const beforeNotes = selectNode(
      edit(notes.replace('<ol', `${figure}<ol`)),
      'figure'
    );
    const aTable = selectNode(edit(`<p>One</p>${table}<p>Two</p>`), 'table');
    const inText = edit('<p>One</p><p>Two</p><p>Three</p>');
    inText.commands.setTextSelection(posOf(inText, 'paragraph', 1) + 2);

    expect(atStart.commands.moveBlockUp()).toBe(false);
    expect(atEnd.commands.moveBlockDown()).toBe(false);
    expect(beforeNotes.commands.moveBlockDown()).toBe(false);
    expect(blocks(beforeNotes).at(-1)).toBe('footnotes');
    expect(aTable.commands.moveBlockDown()).toBe(false);
    expect(aTable.commands.moveBlockUp()).toBe(false);
    expect(inText.commands.moveBlockDown()).toBe(false);
  });
});

describe('layoutsToTry', () => {
  test('moves a block at the centre or a side among them, a side halving one as wide as its column, and its own width back at its own layout', () => {
    const placement = placementOf(edit('').schema.nodes['figure']!)!;

    expect(layoutsToTry(placement, 'center', null)).toEqual([
      { layout: 'center', width: null },
      { layout: 'left', width: 50 },
      { layout: 'right', width: 50 },
      { layout: 'outset-left', width: 50 },
      { layout: 'outset-right', width: 50 },
      { layout: 'wide-left', width: 50 },
      { layout: 'wide-right', width: 50 }
    ]);
    expect(layoutsToTry(placement, 'left', 33)).toContainEqual({
      layout: 'center',
      width: 33
    });
  });

  test('keeps one reaching past both ends of its column, and a gallery, at its own', () => {
    const schema = edit('').schema;

    expect(
      layoutsToTry(placementOf(schema.nodes['figure']!)!, 'wide', null)
    ).toEqual([{ layout: 'wide', width: null }]);
    expect(
      layoutsToTry(placementOf(schema.nodes['gallery']!)!, 'outset', null)
    ).toEqual([{ layout: 'outset', width: null }]);
  });
});

describe('layoutNear', () => {
  test('takes the layout whose box has its middle nearest, at the centre, at a side, then outset and wide at that side', () => {
    const near = (middle: number) =>
      layoutNear(COLUMN_BOXES, middle, 600, 'center')?.layout;

    expect(near(300)).toBe('center');
    expect(near(160)).toBe('left');
    expect(near(40)).toBe('outset-left');
    expect(near(-160)).toBe('wide-left');
    expect(near(440)).toBe('right');
    expect(near(560)).toBe('outset-right');
    expect(near(760)).toBe('wide-right');
  });

  test('keeps its own layout where every box is alike', () => {
    const alike = COLUMN_BOXES.map((box) => ({ ...box, left: 0, right: 600 }));

    expect(layoutNear(alike, 40, 600, 'left')?.layout).toBe('left');
  });

  test("keeps a block's reach where outset's boxes are wide's, one in its column reaching outset", () => {
    // As across an editor whose page reaches no further past its column than
    // outset does.
    const outsetAsWide = COLUMN_BOXES.map((box) =>
      box.layout === 'wide-left'
        ? { ...box, left: -100, right: 200 }
        : box.layout === 'wide-right'
          ? { ...box, left: 400, right: 700 }
          : box
    );
    const near = (middle: number, own: string) =>
      layoutNear(outsetAsWide, middle, 300, own)?.layout;

    expect(near(560, 'wide-left')).toBe('wide-right');
    expect(near(560, 'outset-left')).toBe('outset-right');
    expect(near(40, 'center')).toBe('outset-left');
  });
});

describe('placeNear', () => {
  const places = [0, 100, 250].map((top, pos) => ({
    pos,
    isInside: false,
    top
  }));
  const own = { pos: 9, isInside: false };

  test('takes the place nearest its top', () => {
    expect(placeNear(places, 120, 40, 300, own).pos).toBe(1);
    expect(placeNear(places, 200, 40, 300, own).pos).toBe(2);
  });

  test("takes its own place held further than half its height off the editor's text", () => {
    expect(placeNear(places, -50, 40, 300, own)).toEqual(own);
    expect(placeNear(places, -30, 40, 300, own).pos).toBe(0);
    expect(placeNear(places, 320, 40, 300, own)).toEqual(own);
  });
});

describe('placesBetweenBlocks', () => {
  test('lands a block between any two blocks, at its own place once, and never past the notes', () => {
    const editor = edit(notes.replace('<p>', `<p>One</p>${figure}<p>`));
    const { doc } = editor.state;
    const { pos, node } = blockAt(editor, 'figure');
    const beforeNotes = doc.content.size - doc.lastChild!.nodeSize;

    expect(blocks(editor)).toEqual([
      'One',
      'figure',
      expect.stringContaining('The harbour reopened'),
      'footnotes'
    ]);
    expect(placesBetweenBlocks(doc, pos, node)).toEqual([
      { pos: 0, before: 0 },
      { pos, before: 2 },
      { pos: beforeNotes, before: 3 }
    ]);
  });

  test('never lands a block past the empty paragraph the body ends with', () => {
    const editor = edit(`<p>One</p>${figure}<p>Two</p><p></p>`);
    const { doc } = editor.state;
    const { pos, node } = blockAt(editor, 'figure');
    const beforeLast = doc.content.size - doc.lastChild!.nodeSize;

    expect(placesBetweenBlocks(doc, pos, node).at(-1)).toEqual({
      pos: beforeLast,
      before: 3
    });
  });
});

describe('landBlock', () => {
  test('lands a block inside a paragraph, splitting it there, one undo joining it again', () => {
    const editor = edit(`<p>One two</p>${figure}<p>Three</p>`);
    const { pos, node } = blockAt(editor, 'figure');
    const tr = editor.state.tr;
    const at = landBlock(tr, pos, node, {
      pos: 5,
      isInside: true,
      layout: 'center',
      width: null
    });
    editor.view.dispatch(tr);

    expect(blocks(editor)).toEqual(['One ', 'figure', 'two', 'Three']);
    expect((editor.state.selection as NodeSelection).from).toBe(at);
    expect(editor.state.doc.nodeAt(at)?.type.name).toBe('figure');

    editor.commands.undo();

    expect(blocks(editor)).toEqual(['One two', 'figure', 'Three']);
  });

  test('let go at its own place, changes its layout and width alone, or nothing', () => {
    const editor = edit(`<p>One</p>${figure}<p>Two</p>`);
    const { pos, node } = blockAt(editor, 'figure');
    const unmoved = editor.state.tr;

    landBlock(unmoved, pos, node, {
      pos,
      isInside: false,
      layout: 'center',
      width: null
    });

    expect(unmoved.docChanged).toBe(false);

    const tr = editor.state.tr;
    landBlock(tr, pos, node, {
      pos,
      isInside: false,
      layout: 'left',
      width: 50
    });
    editor.view.dispatch(tr);

    expect(blocks(editor)).toEqual(['One', 'figure', 'Two']);
    expect(nodeAttributes(editor, 'figure')).toMatchObject({
      layout: 'left',
      width: 50
    });
  });
});
