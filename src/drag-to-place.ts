import { Extension, type Editor } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import type { Attrs, Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
  NodeSelection,
  Plugin,
  PluginKey,
  type EditorState,
  type Selection,
  type Transaction
} from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import {
  boxOf,
  distanceFromSpan,
  glide,
  GLIDE_MS,
  HELD_CLASS,
  makeDraggable,
  nearest,
  type Box,
  type Point,
  type Scale
} from './draggable.js';
import {
  isAtSide,
  placementOf,
  reachOf,
  widthAtLayout,
  type Placement
} from './layouts.js';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    dragToPlace: {
      /**
       * Moves the block the selection is or is in, a figure, a gallery or a
       * card, past the body's block before it, the selection staying where it
       * was in the block.
       */
      moveBlockUp: () => ReturnType;
      /**
       * Moves the block the selection is or is in past the body's block after
       * it, never past the notes that close the body.
       */
      moveBlockDown: () => ReturnType;
    };
  }
}

// Within half a pixel of each other, which no one would see: two layouts'
// boxes alike.
const ALIKE_PX = 0.5;

// The styles that take a block held out of the body's flow, at the size it
// was picked up at; `left` and `top` follow the pointer.
const HELD_STYLES = [
  'position',
  'left',
  'top',
  'width',
  'margin',
  'z-index',
  'box-sizing'
];

const ROOM_CLASS = 'tiptap-drag-room';

/**
 * Where a block held would land: between two of the body's blocks, at the
 * position between them, or inside a paragraph of the body's own at the start
 * of one of its lines, splitting it there.
 */
export interface Place {
  pos: number;
  isInside: boolean;
}

/**
 * A place, and how far from the editor's top the block held would stand
 * there.
 */
export interface MeasuredPlace extends Place {
  top: number;
}

/** A place, and the layout and the width a block lands at there. */
export interface Landing extends Place {
  layout: string;
  width: number | null;
}

/**
 * How the body spaces a block standing between two of its blocks at a
 * layout, which its stylesheet gives the body's own blocks alone.
 */
export interface Spacing {
  marginTop: number;
  marginBottom: number;
  clear: string;
  floats: boolean;
}

/**
 * A layout a block held can take as it is dragged, at the width it takes
 * there, and its box across the editor from the editor's left.
 */
export interface LayoutAtHand {
  layout: string;
  width: number | null;
  left: number;
  right: number;
  spacing: Spacing;
}

// The room made for the block held, which the editor's state holds and draws
// as a widget: where the block lands, at the layout and the width it lands
// at.
interface Room extends Landing {
  key: string;
  draw: () => HTMLElement;
}

// The space a paragraph keeps above and below it, which stands between its
// halves once a block splits it.
interface Gaps {
  above: number;
  below: number;
}

interface Block {
  pos: number;
  node: ProseMirrorNode;
  dom: HTMLElement;
}

interface Held extends Block {
  placement: Placement;
  // Its size as it was picked up, which it keeps while held, and where the
  // pointer holds it from its top left corner.
  width: number;
  height: number;
  holdX: number;
  holdY: number;
  // How much the editor is drawn scaled, as a test's frame scales what it
  // shows: the window's pixels to each of the editor's own, in which the
  // block held is positioned and sized.
  scale: Scale;
  // Its own inline values of the styles that hold it.
  ownStyles: [property: string, value: string, priority: string][];
  layouts: LayoutAtHand[];
  // The places it can land, measured each time the room moves.
  places: MeasuredPlace[];
  // The place the room last left, and when. It goes straight back only once
  // the blocks have glided out of its way, as a gallery's image does.
  departure: { place: Place; at: number } | null;
}

const dragToPlaceKey = new PluginKey<Room | null>('dragToPlace');

// Each editor's drag, which a press outside its text is handed to.
const drags = new WeakMap<EditorView, ReturnType<typeof dragBlocks>>();

/**
 * Figures, galleries and cards, the body's blocks placed by a layout, dragged
 * to another place: a figure by its picture, a card anywhere on it, a gallery
 * by what `pickUp` is handed a press on, as a grip; a finger rests on the
 * block selected alone. As a block passes, room is made for it where it would
 * land, between two of the body's blocks or inside a paragraph at the start
 * of a line: a copy of it, unseen, drawn there by the editor, which the page
 * lays out as the block, the text wrapping it and the blocks after it moved,
 * gliding there. Dragged to a side it floats there, and past the column's
 * edge it reaches past it, outset and then wide at that side. Let go, it
 * lands there in one step to undo, a paragraph it lands inside split there,
 * as Enter splits one.
 *
 * Move Up and Move Down, `moveBlockUp` and `moveBlockDown`, move the block
 * selected past its neighbour, from Alt+↑ and Alt+↓ too.
 */
export const DragToPlace = Extension.create({
  name: 'dragToPlace',

  addCommands() {
    return {
      moveBlockUp:
        () =>
        ({ tr, dispatch }) =>
          movePastNeighbour(tr, -1, Boolean(dispatch)),

      moveBlockDown:
        () =>
        ({ tr, dispatch }) =>
          movePastNeighbour(tr, 1, Boolean(dispatch))
    };
  },

  // The keys move a block selected whole: with the cursor in its caption,
  // they are left to the text.
  addKeyboardShortcuts() {
    return {
      'Alt-ArrowUp': () =>
        isSelectedWhole(this.editor.state.selection) &&
        this.editor.commands.moveBlockUp(),
      'Alt-ArrowDown': () =>
        isSelectedWhole(this.editor.state.selection) &&
        this.editor.commands.moveBlockDown()
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<Room | null>({
        key: dragToPlaceKey,
        state: {
          init: () => null,
          // The body changed by anything else while a block is held ends the
          // drag, nothing moved.
          apply: (tr, room) => {
            const changed = tr.getMeta(dragToPlaceKey) as
              Room | null | undefined;

            if (changed !== undefined) {
              return changed;
            }

            return tr.docChanged ? null : room;
          }
        },
        props: {
          decorations: (state) => {
            const room = dragToPlaceKey.getState(state);

            return room
              ? DecorationSet.create(state.doc, [
                  Decoration.widget(room.pos, room.draw, {
                    side: -1,
                    key: room.key,
                    ignoreSelection: true
                  })
                ])
              : null;
          }
        },
        view: (view) => {
          const drag = dragBlocks(view);
          drags.set(view, drag);
          return drag;
        }
      })
    ];
  }
});

/** Whether a block is held, picked up and not yet let go. */
export function isBlockHeld(state: EditorState) {
  return Boolean(dragToPlaceKey.getState(state));
}

/**
 * Hands the editor's drag a press on what stands for the block the selection
 * is or is in, outside the block, as the grip in a gallery's menu: the block
 * is picked up as a press on the block itself picks it up.
 */
export function pickUp(editor: Editor, event: PointerEvent) {
  const block = blockHoldingSelection(editor.state.selection);

  if (block) {
    drags.get(editor.view)?.take(event, block.pos);
  }
}

// The drag of the body's blocks placed by a layout, over the editor's text.
function dragBlocks(view: EditorView) {
  const window = view.dom.ownerDocument.defaultView!;
  let held: Held | null = null;
  const glides = new Set<Animation>();

  const pickUpBlock = (item: HTMLElement, pressedAt: Point) => {
    const block = blockDrawnBy(view, item);
    const placement = block && placementOf(block.node.type);

    if (!block || !placement) {
      return false;
    }

    endGlides();

    // Selected as it is held, so that its room is laid out as it lands,
    // selected: a figure selected shows the line its caption is typed on.
    if (!isSelected(view.state, block.pos)) {
      view.dispatch(
        view.state.tr.setSelection(
          NodeSelection.create(view.state.doc, block.pos)
        )
      );
    }

    if (view.nodeDOM(block.pos) !== item) {
      return false;
    }

    const box = item.getBoundingClientRect();
    const current: Held = {
      ...block,
      placement,
      width: box.width,
      height: box.height,
      holdX: pressedAt.x - box.left,
      holdY: pressedAt.y - box.top,
      scale: scaleOf(view.dom),
      ownStyles: HELD_STYLES.map((property) => [
        property,
        item.style.getPropertyValue(property),
        item.style.getPropertyPriority(property)
      ]),
      layouts: [],
      places: [],
      departure: null
    };
    held = current;

    takeOutOfFlow(current);
    showRoom(
      current,
      { pos: current.pos, isInside: false },
      layoutOf(current.node),
      widthOf(current.node)
    );
    current.layouts = layoutsAtHand(view, current);
    current.places = placesFor(view, current);
    window.addEventListener('resize', cancelOnResize);

    return true;
  };

  const follow = (pointer: Point) => {
    const current = held;
    const room = dragToPlaceKey.getState(view.state);

    if (!current || !room) return;

    holdAt(current, pointer);

    const editor = view.dom.getBoundingClientRect();
    const left = pointer.x - current.holdX - editor.left;
    const top = pointer.y - current.holdY - editor.top;
    const { layout, width } = layoutNear(
      current.layouts,
      left + current.width / 2,
      current.width,
      layoutOf(current.node)
    ) ?? { layout: room.layout, width: room.width };
    const place = placeNear(
      current.places,
      top,
      current.height,
      editor.height,
      { pos: current.pos, isInside: false }
    );
    const isGoingBack =
      current.departure !== null &&
      isSamePlace(place, current.departure.place) &&
      performance.now() - current.departure.at < GLIDE_MS;
    const to = isGoingBack ? room : place;

    if (
      !isSamePlace(to, room) ||
      layout !== room.layout ||
      width !== room.width
    ) {
      moveRoom(current, room, to, layout, width);
    }
  };

  // The room moved to another place or layout, the blocks near the window
  // gliding from where they were seen to where it puts them; a paragraph
  // whose lines wrap anew moves at once.
  const moveRoom = (
    current: Held,
    room: Room,
    to: Place,
    layout: string,
    width: number | null
  ) => {
    const seen = blocksSeen(view, current);

    endGlides();

    if (!isSamePlace(to, room)) {
      current.departure = {
        place: { pos: room.pos, isInside: room.isInside },
        at: performance.now()
      };
    }

    showRoom(current, to, layout, width);
    current.places = placesFor(view, current);
    glideFrom(seen);
  };

  const showRoom = (
    current: Held,
    place: Place,
    layout: string,
    width: number | null
  ) => {
    const gaps = place.isInside ? gapsOfParagraphAt(view, place.pos) : null;
    const room: Room = {
      ...place,
      layout,
      width,
      key: `${ROOM_CLASS}:${place.pos}:${place.isInside}:${layout}:${width}`,
      draw: () => drawRoom(current, layout, width, gaps)
    };

    view.dispatch(view.state.tr.setMeta(dragToPlaceKey, room));
  };

  // Let go, the block lands at the room's place, layout and width, in one
  // step to undo, and glides there from where it was held; let go at its own
  // place and layout, it changes nothing. Either way it is left selected.
  const drop = () => {
    const current = held;
    const room = dragToPlaceKey.getState(view.state);

    if (!current || !room) return;

    finish();
    endGlides();

    const seenAt = boxOf(current.dom);
    putBackStyles(current);

    const tr = view.state.tr.setMeta(dragToPlaceKey, null);
    const at = landBlock(tr, current.pos, current.node, room);

    view.focus();
    view.dispatch(tr);

    const landed = view.nodeDOM(at);

    if (landed instanceof HTMLElement) {
      startGlide(landed, seenAt, boxOf(landed));
    }
  };

  // Put back, it glides to its place from where it was held, and the blocks
  // its room moved glide back.
  const putBack = () => {
    const current = held;

    if (!current) return;

    finish();

    const seen = blocksSeen(view, current);
    const seenAt = boxOf(current.dom);

    endGlides();
    putBackStyles(current);
    view.dispatch(view.state.tr.setMeta(dragToPlaceKey, null));
    glideFrom(seen);
    startGlide(current.dom, seenAt, boxOf(current.dom));
  };

  // Selected as ProseMirror selects a block clicked, which the drag keeps the
  // press from.
  const select = (item: HTMLElement) => {
    const block = blockDrawnBy(view, item);

    if (!block) return;

    view.focus();
    view.dispatch(
      view.state.tr
        .setSelection(NodeSelection.create(view.state.doc, block.pos))
        .setMeta('pointer', true)
    );
  };

  // The blocks near the window, each from where it was seen to where it is
  // laid out now, those of their size alone.
  const glideFrom = (seen: Map<HTMLElement, Box>) => {
    for (const [dom, seenAt] of seen) {
      const laidOutAt = boxOf(dom);

      if (
        Math.abs(seenAt.width - laidOutAt.width) < ALIKE_PX &&
        Math.abs(seenAt.height - laidOutAt.height) < ALIKE_PX
      ) {
        startGlide(dom, seenAt, laidOutAt);
      }
    }
  };

  const startGlide = (dom: HTMLElement, seenAt: Box, laidOutAt: Box) => {
    const animation = glide(dom, seenAt, laidOutAt, scaleOf(view.dom));

    if (animation) {
      const forget = () => glides.delete(animation);

      glides.add(animation);
      animation.addEventListener('finish', forget);
      animation.addEventListener('cancel', forget);
    }
  };

  const endGlides = () => {
    for (const animation of [...glides]) {
      animation.cancel();
    }
  };

  const cancelOnResize = () => {
    draggable.cancel();
  };

  const finish = () => {
    held = null;
    window.removeEventListener('resize', cancelOnResize);
  };

  const draggable = makeDraggable(view.dom, {
    itemAt: (target, isTouch) => {
      const block = blockPressed(view, target);

      return block && (!isTouch || isSelected(view.state, block.pos))
        ? block.dom
        : null;
    },
    canDrag: () => view.editable,
    onPickUp: pickUpBlock,
    onFollow: follow,
    onDrop: drop,
    onCancel: putBack,
    onClick: select
  });

  return {
    take: (event: PointerEvent, pos: number) => {
      const node = view.state.doc.nodeAt(pos);
      const dom = view.nodeDOM(pos);

      if (
        node &&
        placementOf(node.type) &&
        view.state.doc.resolve(pos).depth === 0 &&
        dom instanceof HTMLElement
      ) {
        draggable.take(event, dom);
      }
    },
    update: () => {
      const current = held;

      if (current && !isBlockHeld(view.state)) {
        finish();
        endGlides();
        putBackStyles(current);
        draggable.abandon();
      }
    },
    destroy: () => {
      const current = held;

      if (current) {
        finish();
        putBackStyles(current);
      }

      draggable.destroy();
      endGlides();
      drags.delete(view);
    }
  };
}

// The block the selection is or is in, one placed by a layout, moved past the
// body's block before or after it, each move a step of its own to undo:
// refused at the body's start, and at its end or before its notes, which close
// it. The block passed is what is taken out and put back on the other side, so
// the selection stays where it was in the block moved.
function movePastNeighbour(tr: Transaction, step: -1 | 1, isDone: boolean) {
  const { doc } = tr;
  const block = blockHoldingSelection(tr.selection);

  if (!block) {
    return false;
  }

  const { node, pos, index } = block;
  const passed = index + step < blocksEnd(doc) && doc.maybeChild(index + step);
  const landing = step < 0 ? index - 1 : index + 2;

  if (!passed || !doc.canReplaceWith(landing, landing, node.type)) {
    return false;
  }

  if (isDone) {
    if (step < 0) {
      const before = pos - passed.nodeSize;

      tr.delete(before, pos).insert(before + node.nodeSize, passed);
    } else {
      const after = pos + node.nodeSize;

      tr.delete(after, after + passed.nodeSize).insert(pos, passed);
    }

    closeHistory(tr);
    tr.scrollIntoView();
  }

  return true;
}

// The body's block placed by a layout that the selection is or is in: a figure
// selected whole, the text of its caption, one of a gallery's images.
function blockHoldingSelection(selection: Selection) {
  const { $from, $to } = selection;
  const index = $from.index(0);
  const node = $from.doc.maybeChild(index);
  const isInside = $from.depth > 0 && $to.depth > 0 && $to.index(0) === index;

  if (
    !node ||
    !placementOf(node.type) ||
    !(isSelectedWhole(selection) || isInside)
  ) {
    return null;
  }

  return { node, pos: $from.posAtIndex(index, 0), index };
}

function isSelectedWhole(selection: Selection) {
  return selection instanceof NodeSelection && selection.$from.depth === 0;
}

/**
 * The block at `from` landed: moved to its landing's place, a paragraph it
 * lands inside split there, at the landing's layout and width, in one step to
 * undo, and selected. Landing at its own place and layout, it changes
 * nothing but the selection. Returns where it lands.
 */
export function landBlock(
  tr: Transaction,
  from: number,
  node: ProseMirrorNode,
  landing: Landing
) {
  const attrs: Attrs =
    'width' in node.attrs
      ? { ...node.attrs, layout: landing.layout, width: landing.width }
      : { ...node.attrs, layout: landing.layout };
  let at = from;

  if (!isSamePlace(landing, { pos: from, isInside: false })) {
    at = moveBlock(tr, from, node, landing, attrs);
  } else if (
    landing.layout !== layoutOf(node) ||
    landing.width !== widthOf(node)
  ) {
    tr.setNodeMarkup(from, undefined, attrs);
  }

  if (tr.docChanged) {
    closeHistory(tr);
  }

  tr.setSelection(NodeSelection.create(tr.doc, at));

  return at;
}

// The block at `from` moved to a place, a paragraph it lands inside split
// there, at the attributes given, and selected: where it lands.
function moveBlock(
  tr: Transaction,
  from: number,
  node: ProseMirrorNode,
  place: Place,
  attrs: Attrs
) {
  const steps = tr.steps.length;

  tr.delete(from, from + node.nodeSize);

  let at = tr.mapping.slice(steps).map(place.pos);

  if (place.isInside) {
    tr.split(at);
    at += 1;
  }

  tr.insert(at, node.type.create(attrs, node.content, node.marks));
  tr.setSelection(NodeSelection.create(tr.doc, at));

  return at;
}

// The block placed by a layout a press on `target` picks up: a figure pressed
// on its picture, a card anywhere on it, never on a handle sizing it or on
// text written in place. A gallery's images are dragged among themselves,
// and their drag takes a press on one before this one sees it: a gallery is
// picked up only by what `pickUp` is handed.
function blockPressed(view: EditorView, target: Element) {
  if (target.closest('[data-resize-handle]')) {
    return null;
  }

  const block = blockHolding(view, target);

  if (!block || !placementOf(block.node.type)) {
    return null;
  }

  if (block.node.isAtom) {
    return block;
  }

  const pressed = nodePressed(view, block, target);

  return pressed?.isLeaf && !pressed.isText ? block : null;
}

// The body's block whose drawing holds `target`.
function blockHolding(view: EditorView, target: Node): Block | null {
  const { doc } = view.state;
  let pos = 0;

  for (let index = 0; index < doc.childCount; index++) {
    const node = doc.child(index);
    const dom = view.nodeDOM(pos);

    if (dom instanceof HTMLElement && dom.contains(target)) {
      return { pos, node, dom };
    }

    pos += node.nodeSize;
  }

  return null;
}

// The body's block `dom` draws.
function blockDrawnBy(view: EditorView, dom: HTMLElement) {
  const block = blockHolding(view, dom);

  return block?.dom === dom ? block : null;
}

// The innermost of a block's nodes whose drawing holds `target`.
function nodePressed(view: EditorView, { pos, node }: Block, target: Element) {
  let pressed: ProseMirrorNode | null = null;

  node.descendants((child, offset) => {
    if (!view.nodeDOM(pos + 1 + offset)?.contains(target)) {
      return false;
    }

    pressed = child;
    return true;
  });

  return pressed as ProseMirrorNode | null;
}

function isSelected(state: EditorState, pos: number) {
  return (
    state.selection instanceof NodeSelection && state.selection.from === pos
  );
}

function isSamePlace(one: Place, other: Place) {
  return one.pos === other.pos && one.isInside === other.isInside;
}

function layoutOf(node: ProseMirrorNode) {
  return node.attrs['layout'] as string;
}

function widthOf(node: ProseMirrorNode) {
  return (node.attrs['width'] as number | null | undefined) ?? null;
}

// Whether a layout keeps its block in its column, at its centre or at one of
// its sides, which a drag sideways moves it among.
function movesSideways(layout: string) {
  return layout === 'center' || isAtSide(layout);
}

function takeOutOfFlow({ dom, width, scale }: Held) {
  dom.style.position = 'absolute';
  dom.style.width = `${width / scale.scaleX}px`;
  dom.style.margin = '0';
  dom.style.zIndex = '1';
  dom.style.boxSizing = 'border-box';
}

function putBackStyles({ dom, ownStyles }: Held) {
  for (const [property, value, priority] of ownStyles) {
    if (value) {
      dom.style.setProperty(property, value, priority);
    } else {
      dom.style.removeProperty(property);
    }
  }
}

// The block held drawn with its top left corner where the pointer holds it,
// positioned within what positions it, the editor's text, which ProseMirror's
// stylesheet positions.
function holdAt({ dom, holdX, holdY, scale }: Held, pointer: Point) {
  const origin = (dom.offsetParent as HTMLElement | null) ?? dom.parentElement;

  if (!origin) return;

  const box = origin.getBoundingClientRect();
  const left = (pointer.x - holdX - box.left) / scale.scaleX;
  const top = (pointer.y - holdY - box.top) / scale.scaleY;

  dom.style.left = `${left - origin.clientLeft}px`;
  dom.style.top = `${top - origin.clientTop}px`;
}

// How much an element is drawn scaled: the window's pixels to each of its own.
function scaleOf(element: HTMLElement): Scale {
  const { width, height } = element.getBoundingClientRect();

  return {
    scaleX: width / element.offsetWidth || 1,
    scaleY: height / element.offsetHeight || 1
  };
}

// A box drawn at a layout and a width, as the block's node view draws it.
function drawAt(
  box: HTMLElement,
  placement: Placement,
  layout: string,
  width: number | null
) {
  for (const each of placement.layouts) {
    box.classList.toggle(`tiptap-align-${each}`, each === layout);
  }

  if (width !== null && placement.sizedLayouts.includes(layout)) {
    box.style.setProperty('--tiptap-width', `${width}%`);
  } else {
    box.style.removeProperty('--tiptap-width');
  }
}

// The block held, copied as the room made for it at a layout and a width:
// ProseMirror's mark of a node selected and the drag's of the block held
// taken off, hidden from assistive technology, and each of its pictures the
// image the block has already loaded, so that the room fetches nothing and
// takes the shape the block does.
function copyOf(held: Held, layout: string, width: number | null) {
  const { dom, node, placement, ownStyles } = held;
  const copy = dom.cloneNode(true) as HTMLElement;

  for (const [property, value, priority] of ownStyles) {
    if (value) {
      copy.style.setProperty(property, value, priority);
    } else {
      copy.style.removeProperty(property);
    }
  }

  if (layout !== layoutOf(node) || width !== widthOf(node)) {
    drawAt(copy, placement, layout, width);
  }

  copy.classList.remove('ProseMirror-selectednode', HELD_CLASS);
  copy.classList.add(ROOM_CLASS);
  copy.setAttribute('aria-hidden', 'true');
  copy.removeAttribute('id');

  for (const each of copy.querySelectorAll('[id]')) {
    each.removeAttribute('id');
  }

  const loaded = dom.querySelectorAll('img');
  copy.querySelectorAll('img').forEach((img, index) => {
    const src = loaded[index]?.currentSrc;

    img.removeAttribute('srcset');
    img.removeAttribute('sizes');
    img.removeAttribute('loading');

    if (src) {
      img.src = src;
    }
  });

  for (const source of copy.querySelectorAll('source')) {
    source.remove();
  }

  return copy;
}

// The room made for the block held: its copy, at the layout and the width it
// lands at. Inside a paragraph it carries the spacing the body gives it
// between two of its blocks, which the stylesheet gives the body's own blocks
// alone, and the gap the paragraph keeps below it, so that the paragraph is
// laid out as it would be split there: a block that does not float spaced
// from each half by the larger of its own and the paragraph's, and a float
// after a break as tall as the gap, at the top of the second half, whose text
// wraps it.
function drawRoom(
  held: Held,
  layout: string,
  width: number | null,
  gaps: Gaps | null
) {
  const copy = copyOf(held, layout, width);
  const spacing = held.layouts.find((each) => each.layout === layout)?.spacing;

  if (!gaps || !spacing) {
    return copy;
  }

  const room = held.dom.ownerDocument.createElement('span');
  room.style.display = 'contents';
  copy.style.clear = spacing.clear;

  if (spacing.floats) {
    const gap = held.dom.ownerDocument.createElement('span');
    gap.style.display = 'block';
    gap.style.height = `${Math.max(gaps.below, gaps.above)}px`;
    copy.style.marginTop = `${spacing.marginTop}px`;
    copy.style.marginBottom = `${spacing.marginBottom}px`;
    room.append(gap, copy);
  } else {
    copy.style.marginTop = `${Math.max(gaps.below, spacing.marginTop)}px`;
    copy.style.marginBottom = `${Math.max(spacing.marginBottom, gaps.above)}px`;
    room.append(copy);
  }

  return room;
}

// The room drawn in the editor, the block's copy.
function roomIn(view: EditorView) {
  return view.dom.querySelector<HTMLElement>(`.${ROOM_CLASS}`);
}

function gapsOfParagraphAt(view: EditorView, pos: number): Gaps {
  const dom = view.nodeDOM(view.state.doc.resolve(pos).before(1));

  if (!(dom instanceof HTMLElement)) {
    return { above: 0, below: 0 };
  }

  const style = dom.ownerDocument.defaultView!.getComputedStyle(dom);

  return {
    above: parseFloat(style.marginTop) || 0,
    below: parseFloat(style.marginBottom) || 0
  };
}

// The layouts the block held can take as it is dragged, each measured with
// the room laid out in it in turn at the block's own place: a layout puts a
// box at the same place across the page wherever it lands.
function layoutsAtHand(view: EditorView, held: Held): LayoutAtHand[] {
  const room = roomIn(view);
  const { placement, node } = held;
  const layouts = layoutsToTry(placement, layoutOf(node), widthOf(node));

  if (!room) {
    return [];
  }

  const editorLeft = view.dom.getBoundingClientRect().left;
  const measured = layouts.map(({ layout, width }) => {
    if (layouts.length > 1) {
      drawAt(room, placement, layout, width);
    }

    const box = room.getBoundingClientRect();
    const style = room.ownerDocument.defaultView!.getComputedStyle(room);

    return {
      layout,
      width,
      left: box.left - editorLeft,
      right: box.right - editorLeft,
      spacing: {
        marginTop: parseFloat(style.marginTop) || 0,
        marginBottom: parseFloat(style.marginBottom) || 0,
        clear: style.clear,
        floats: style.float !== '' && style.float !== 'none'
      }
    };
  });

  if (layouts.length > 1) {
    drawAt(room, placement, layoutOf(node), widthOf(node));
  }

  return measured;
}

/**
 * The layouts a block can take as it is dragged, at the width it takes in
 * each. A block at the centre or at a side moves among those its node takes;
 * one reaching past both ends of its column, or a gallery, keeps its own.
 * Each width is reckoned from the block's own: one as wide as its column set
 * to a side is narrowed to half of it, and at its own layout it is its own.
 */
export function layoutsToTry(
  placement: Placement,
  layout: string,
  width: number | null
) {
  const layouts = movesSideways(layout)
    ? placement.layouts.filter(movesSideways)
    : [layout];

  return layouts.map((each) => ({
    layout: each,
    width:
      each === layout
        ? width
        : placement.sizedLayouts.includes(each)
          ? widthAtLayout(each, width, placement.widths)
          : null
  }));
}

/**
 * The layout a block held `width` wide takes with its middle `middle` from
 * the editor's left: of those it can take, the one whose box has its middle
 * nearest, and among those alike the width nearest its own, then its own,
 * `own`, then the one reaching as far past the column as its own, or nearest
 * that. Where every box is alike, as below `--md-max`, it keeps its own; where
 * outset reaches as far as wide, as in an editor with little room beside its
 * column, a block wide at one side is wide at the other, and one in its column
 * outset.
 */
export function layoutNear(
  layouts: LayoutAtHand[],
  middle: number,
  width: number,
  own: string
) {
  const offMiddle = (each: LayoutAtHand) =>
    Math.abs((each.left + each.right) / 2 - middle);
  const offWidth = (each: LayoutAtHand) =>
    Math.abs(each.right - each.left - width);
  const offReach = (each: LayoutAtHand) =>
    Math.abs(reachOf(each.layout) - reachOf(own));

  if (layouts.length === 0) {
    return null;
  }

  const nearestMiddle = Math.min(...layouts.map(offMiddle));
  const nearMiddle = layouts.filter(
    (each) => offMiddle(each) - nearestMiddle < ALIKE_PX
  );
  const nearestWidth = Math.min(...nearMiddle.map(offWidth));
  const nearWidth = nearMiddle.filter(
    (each) => offWidth(each) - nearestWidth < ALIKE_PX
  );

  return (
    nearWidth.find((each) => each.layout === own) ??
    nearWidth.reduce((nearest, each) =>
      offReach(each) < offReach(nearest) ? each : nearest
    )
  );
}

/**
 * The place a block held `height` tall lands at with its top `top` from the
 * editor's top: of the places measured, the nearest, unless it is held further
 * than half its height above or below the editor's text, when it is over its
 * own place, `own`, again, as a gallery's image dragged off its gallery is.
 */
export function placeNear(
  places: MeasuredPlace[],
  top: number,
  height: number,
  editorHeight: number,
  own: Place
): Place {
  const middle = top + height / 2;

  if (
    places.length === 0 ||
    distanceFromSpan(middle, 0, editorHeight) > height / 2
  ) {
    return own;
  }

  const { pos, isInside } = nearest(places, (place) =>
    Math.abs(place.top - top)
  );

  return { pos, isInside };
}

// The places the block held can land, each where it would stand from the
// editor's top, measured with the room where it is: between any two of the
// body's blocks it can stand between, its own place among them, and inside
// each of the body's paragraphs near the window at the start of every line
// but the first. The room's own place stands where the room does.
function placesFor(view: EditorView, held: Held): MeasuredPlace[] {
  const { doc, schema } = view.state;
  const window = view.dom.ownerDocument.defaultView!;
  const room = dragToPlaceKey.getState(view.state);
  const roomBox = roomIn(view)?.getBoundingClientRect();
  const editorTop = view.dom.getBoundingClientRect().top;
  // Each of the body's blocks standing in its flow, the block held not among
  // them, where it is drawn.
  const drawn: { index: number; box: DOMRect }[] = [];
  let pos = 0;

  for (let index = 0; index < doc.childCount; index++) {
    const dom = view.nodeDOM(pos);

    if (dom instanceof HTMLElement && pos !== held.pos) {
      drawn.push({ index, box: dom.getBoundingClientRect() });
    }

    pos += doc.child(index).nodeSize;
  }

  // Where a block landing before the body's block at `index` stands: that
  // block's top, or the last one's bottom where none is left.
  const topBefore = (index: number) => {
    const next = drawn.find((each) => each.index >= index);
    const box = next?.box ?? drawn.at(-1)?.box;

    return (next ? box?.top : box?.bottom) ?? 0;
  };

  const places: MeasuredPlace[] = placesBetweenBlocks(
    doc,
    held.pos,
    held.node
  ).map(({ pos, before }) => ({
    pos,
    isInside: false,
    top: topBefore(before) - editorTop
  }));
  pos = 0;

  for (let index = 0; index < doc.childCount; index++) {
    const child = doc.child(index);

    if (child.type === schema.nodes['paragraph']) {
      const box = drawn.find((each) => each.index === index)?.box;

      if (
        box &&
        box.bottom > -window.innerHeight &&
        box.top < 2 * window.innerHeight
      ) {
        places.push(...lineStarts(view, pos, child, editorTop));
      }
    }

    pos += child.nodeSize;
  }

  if (room && roomBox) {
    for (const place of places) {
      if (isSamePlace(place, room)) {
        place.top = roomBox.top - editorTop;
      }
    }
  }

  return places;
}

/**
 * The places between two of the body's blocks a block at `from` can land:
 * wherever its node can stand, never after the notes that close the body or
 * past where its blocks end, and its own place once, before it. Each names,
 * by its index, the body's block it stands before there, the block itself not
 * counted at its own place.
 */
export function placesBetweenBlocks(
  doc: ProseMirrorNode,
  from: number,
  node: ProseMirrorNode
) {
  const places: { pos: number; before: number }[] = [];
  const end = from + node.nodeSize;
  let pos = 0;

  for (let index = 0; index <= blocksEnd(doc); index++) {
    if (pos === from) {
      places.push({ pos, before: index + 1 });
    } else if (pos !== end && doc.canReplaceWith(index, index, node.type)) {
      places.push({ pos, before: index });
    }

    pos += doc.maybeChild(index)?.nodeSize ?? 0;
  }

  return places;
}

// How many of the body's blocks a block placed by a layout moves among: all
// but the empty paragraph the body ends with, which StarterKit keeps after a
// block at its end for the cursor to stand in. One moved past it would only
// see another made after it.
function blocksEnd(doc: ProseMirrorNode) {
  const last = doc.lastChild;

  return last &&
    last.type === doc.type.schema.nodes['paragraph'] &&
    last.content.size === 0
    ? doc.childCount - 1
    : doc.childCount;
}

// Where each line of a paragraph but its first starts, and how far from the
// editor's top: a line starts at the first character standing below the
// line before it. A room drawn inside the paragraph is none of its text.
function lineStarts(
  view: EditorView,
  pos: number,
  paragraph: ProseMirrorNode,
  editorTop: number
): MeasuredPlace[] {
  const end = pos + paragraph.nodeSize - 1;
  const starts: MeasuredPlace[] = [];
  let lineStart = pos + 1;
  let line = view.coordsAtPos(lineStart, 1);

  const isBelowLine = (at: number) =>
    view.coordsAtPos(at, 1).top >= line.bottom - 1;

  while (lineStart < end && isBelowLine(end)) {
    let low = lineStart + 1;
    let high = end;

    while (low < high) {
      const middle = Math.floor((low + high) / 2);

      if (isBelowLine(middle)) {
        high = middle;
      } else {
        low = middle + 1;
      }
    }

    lineStart = low;
    line = view.coordsAtPos(lineStart, 1);
    starts.push({ pos: lineStart, isInside: true, top: line.top - editorTop });
  }

  return starts;
}

// The body's blocks in or near the window, each where it is seen, the block
// held not among them.
function blocksSeen(view: EditorView, held: Held) {
  const window = view.dom.ownerDocument.defaultView!;
  const seen = new Map<HTMLElement, Box>();

  view.state.doc.forEach((_node, pos) => {
    const dom = view.nodeDOM(pos);

    if (!(dom instanceof HTMLElement) || dom === held.dom) return;

    const box = boxOf(dom);

    if (
      box.top + box.height > -window.innerHeight &&
      box.top < 2 * window.innerHeight
    ) {
      seen.set(dom, box);
    }
  });

  return seen;
}
