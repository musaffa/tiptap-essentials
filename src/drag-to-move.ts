import {
  boxOf,
  distanceFromSpan,
  glide,
  GLIDE_MS,
  makeDraggable,
  nearest,
  transformFor,
  type Box,
  type Point
} from './draggable.js';

export interface DragToMoveOptions {
  /**
   * An item let go in another place: its place and the place it took, each
   * from 0. The list is expected to be drawn again in that order before it
   * returns, and to say whether it was.
   */
  onMove: (from: number, to: number) => boolean;

  /** A press on an item let go without dragging it: a click, or a tap. */
  onClick: (place: number) => void;

  /** Whether the items can be picked up now. */
  canDrag: () => boolean;
}

interface Row {
  top: number;
  bottom: number;
  items: HTMLElement[];
}

interface Drag {
  item: HTMLElement;
  // The other items, in the order the drag began with, which it never changes.
  others: HTMLElement[];
  from: number;
  // The place the item takes if it is let go now.
  to: number;
  // The place it last left, and when. It goes straight back only once the
  // others have glided out of its way: rows formed anew by a move can put the
  // way back under it, and it would go to and fro.
  departure: { place: number; at: number } | null;
  // Where each item is laid out with this one at `to`, from the list's top
  // left corner.
  boxes: Map<HTMLElement, Box>;
  // The item's size as it was picked up, which it keeps while held.
  width: number;
  height: number;
  // Where the pointer holds it, from its top left corner.
  holdX: number;
  holdY: number;
  // What a px of the list's own measures on the screen, which a transform on
  // an ancestor makes other than 1.
  scaleX: number;
  scaleY: number;
}

/**
 * Lets the items of a list, the children of `list`, be dragged into another
 * order, by the drag `makeDraggable` makes. As an item passes over the
 * others, the list is laid out with it in the place it would take, and they
 * glide there, growing or shrinking where the layout sizes them by the items
 * beside them, as a gallery's rows do; the item held keeps the size it was
 * picked up at. Let go, it settles in the room made for it. Dragged off the
 * list, room is made for it in its own place again, and Escape puts it back
 * there too.
 *
 * The list is laid out in another order by its items' `order`, which a flex or
 * grid layout follows, rather than by moving them: the nodes are the editor's,
 * moved by `onMove` once the item has moved in the document.
 *
 * Returns what stops it.
 */
export function dragToMove(
  list: HTMLElement,
  { onMove, onClick, canDrag }: DragToMoveOptions
) {
  const window = list.ownerDocument.defaultView!;
  let drag: Drag | undefined;
  const glides = new Map<HTMLElement, Animation>();
  // Each item raised over the others, and its own inline `position`.
  const ownPositions = new Map<HTMLElement, string>();

  const pickUp = (item: HTMLElement, pressedAt: Point) => {
    const items = [...list.children] as HTMLElement[];
    const from = items.indexOf(item);

    if (from === -1) {
      return false;
    }

    endGlides();

    const box = list.getBoundingClientRect();
    const { left, top, width, height } = item.getBoundingClientRect();

    drag = {
      item,
      others: items.filter((each) => each !== item),
      from,
      to: from,
      departure: null,
      boxes: new Map(),
      width,
      height,
      holdX: pressedAt.x - left,
      holdY: pressedAt.y - top,
      scaleX: box.width / list.offsetWidth || 1,
      scaleY: box.height / list.offsetHeight || 1
    };

    raise(item);
    layOut(drag);

    return true;
  };

  const follow = (pointer: Point) => {
    if (!drag) return;

    if (!isIntact(drag, list)) {
      draggable.abandon();
      abandon();
      return;
    }

    const box = list.getBoundingClientRect();
    const left = pointer.x - drag.holdX - box.left;
    const top = pointer.y - drag.holdY - box.top;
    const to = placeNear(drag, left + drag.width / 2, top + drag.height / 2);
    const isGoingBack =
      to === drag.departure?.place &&
      performance.now() - drag.departure.at < GLIDE_MS;

    if (to !== drag.to && !isGoingBack) {
      makeRoom(drag, to);
    }

    holdAt(drag, left, top);
  };

  // The others glide from where they are seen to where the list lays them
  // out with the item at `to`.
  const makeRoom = (current: Drag, to: number) => {
    const { others } = current;
    const box = list.getBoundingClientRect();
    const seenAt = new Map(others.map((each) => [each, boxOf(each, box)]));

    for (const each of others) {
      glides.get(each)?.cancel();
    }

    current.departure = { place: current.to, at: performance.now() };
    current.to = to;
    layOut(current);

    for (const each of others) {
      glideItem(each, seenAt.get(each)!, current.boxes.get(each)!, current);
    }
  };

  const layOut = (current: Drag) => {
    // Its own transform would be read as where it is laid out.
    current.item.style.removeProperty('transform');

    const items = orderWith(current, current.to);
    items.forEach((each, place) => {
      each.style.order = String(place);
    });

    const box = list.getBoundingClientRect();
    current.boxes = new Map(items.map((each) => [each, boxOf(each, box)]));
  };

  // The item drawn with its top left corner at left, top from the list's, at
  // the size it was picked up at.
  const holdAt = (current: Drag, left: number, top: number) => {
    const { item, boxes, width, height } = current;

    item.style.transformOrigin = '0 0';
    item.style.transform = transformFor(
      { left, top, width, height },
      boxes.get(item)!,
      current
    );
  };

  const glideItem = (
    item: HTMLElement,
    start: Box,
    end: Box,
    scale: { scaleX: number; scaleY: number },
    onEnd?: () => void
  ) => {
    const animation = glide(item, start, end, scale);

    if (!animation) {
      onEnd?.();
      return;
    }

    const forget = () => {
      if (glides.get(item) === animation) {
        glides.delete(item);
      }
    };

    glides.set(item, animation);
    animation.addEventListener('cancel', forget);
    animation.addEventListener('finish', () => {
      forget();
      onEnd?.();
    });
  };

  // Let go, the items glide from where they are seen to where they are laid
  // out once `onMove` has drawn the list again: in the new order, or in the
  // old one where the item goes back to its place.
  const settle = (current: Drag, to: number) => {
    drag = undefined;

    if (!isIntact(current, list)) {
      endGlides();
      return;
    }

    const box = list.getBoundingClientRect();
    const seenAt = new Map(
      orderWith(current, current.from).map((each) => [each, boxOf(each, box)])
    );

    endGlides();

    const isMoved = to !== current.from && onMove(current.from, to);

    glideIntoPlace(
      current,
      seenAt,
      orderWith(current, isMoved ? to : current.from)
    );
  };

  // The list's nodes, drawn in `order`, each glide from where the item in its
  // place was seen: the nodes `onMove` draws anew are not the ones seen.
  const glideIntoPlace = (
    current: Drag,
    seenAt: Map<HTMLElement, Box>,
    order: HTMLElement[]
  ) => {
    const nodes = [...list.children] as HTMLElement[];

    if (nodes.length !== order.length) return;

    const box = list.getBoundingClientRect();
    const ends = nodes.map((each) => boxOf(each, box));
    const item = nodes[order.indexOf(current.item)]!;

    raise(item);
    nodes.forEach((each, place) => {
      glideItem(
        each,
        seenAt.get(order[place]!)!,
        ends[place]!,
        current,
        each === item ? () => resetStyles([item]) : undefined
      );
    });
  };

  // Drawn again under the drag by an edit it did not make, the list no
  // longer holds the items its places count, so nothing is moved.
  const abandon = () => {
    drag = undefined;
    endGlides();
  };

  const endGlides = () => {
    for (const animation of [...glides.values()]) {
      animation.cancel();
    }

    resetStyles([...list.children] as HTMLElement[]);
  };

  // Raised by a z-index, which a static block ignores.
  const raise = (item: HTMLElement) => {
    ownPositions.set(item, item.style.position);
    item.style.zIndex = '1';

    if (window.getComputedStyle(item).position === 'static') {
      item.style.position = 'relative';
    }
  };

  const resetStyles = (items: HTMLElement[]) => {
    for (const each of items) {
      each.style.removeProperty('order');
      each.style.removeProperty('transform');
      each.style.removeProperty('transform-origin');

      if (ownPositions.has(each)) {
        each.style.removeProperty('z-index');
        each.style.position = ownPositions.get(each)!;
        ownPositions.delete(each);
      }
    }
  };

  // A picture inside an item is never the browser's to drag away, pressed or
  // not.
  const keepPictureInPlace = (event: DragEvent) => {
    event.preventDefault();
  };

  const draggable = makeDraggable(list, {
    itemAt: (target) =>
      ([...list.children].find((child) => child.contains(target)) as
        HTMLElement | undefined) ?? null,
    canDrag,
    onPickUp: pickUp,
    onFollow: follow,
    onDrop: () => {
      if (drag) settle(drag, drag.to);
    },
    onCancel: () => {
      if (drag) settle(drag, drag.from);
    },
    onClick: (item) => {
      if (item.parentElement === list) {
        onClick([...list.children].indexOf(item));
      }
    }
  });

  list.addEventListener('dragstart', keepPictureInPlace);

  return () => {
    list.removeEventListener('dragstart', keepPictureInPlace);
    draggable.destroy();
    drag = undefined;
    endGlides();
  };
}

// The items in the order the list lays them out with the one dragged at
// `place`.
function orderWith({ item, others }: Drag, place: number) {
  return [...others.slice(0, place), item, ...others.slice(place)];
}

function isIntact({ item, others }: Drag, list: HTMLElement) {
  return (
    list.children.length === others.length + 1 &&
    [item, ...others].every((each) => each.parentElement === list)
  );
}

// The place the item dragged takes with its centre at x, y from the list's
// top left corner: beside the item nearest it, before or after it by the side
// of its middle the centre is on. That side is read across a row of several,
// and down a row of one, as in a column of items one above another, unless
// the centre is beside it. Over the room made for it, it keeps the place it
// has; further than half itself beyond the items' bounds, it is off the list
// and takes its own.
function placeNear(drag: Drag, x: number, y: number) {
  const { item, others, boxes, from, to, width, height } = drag;
  const bounds = boundsOf([...boxes.values()]);
  const isOffList =
    distanceFromSpan(x, bounds.left, bounds.right) > width / 2 ||
    distanceFromSpan(y, bounds.top, bounds.bottom) > height / 2;

  if (isOffList) return from;

  const row = nearest(rowsOf(orderWith(drag, to), boxes), (each) =>
    distanceFromSpan(y, each.top, each.bottom)
  );
  const beside = nearest(row.items, (each) => {
    const box = boxes.get(each)!;

    return distanceFromSpan(x, box.left, box.left + box.width);
  });

  if (beside === item) return to;

  const box = boxes.get(beside)!;
  const isAcross =
    row.items.length > 1 ||
    distanceFromSpan(x, box.left, box.left + box.width) > 0;
  const isBefore = isAcross
    ? x < box.left + box.width / 2
    : y < box.top + box.height / 2;
  const place = others.indexOf(beside);

  return isBefore ? place : place + 1;
}

// Items side by side, as a flex or grid layout wraps them: one whose middle
// is above the bottom of the row before it is in that row.
function rowsOf(items: HTMLElement[], boxes: Map<HTMLElement, Box>) {
  const rows: Row[] = [];

  for (const item of items) {
    const box = boxes.get(item)!;
    const row = rows.at(-1);
    const bottom = box.top + box.height;

    if (row && box.top + box.height / 2 < row.bottom) {
      row.items.push(item);
      row.top = Math.min(row.top, box.top);
      row.bottom = Math.max(row.bottom, bottom);
    } else {
      rows.push({ top: box.top, bottom, items: [item] });
    }
  }

  return rows;
}

function boundsOf(boxes: Box[]) {
  return {
    left: Math.min(...boxes.map((box) => box.left)),
    top: Math.min(...boxes.map((box) => box.top)),
    right: Math.max(...boxes.map((box) => box.left + box.width)),
    bottom: Math.max(...boxes.map((box) => box.top + box.height))
  };
}
