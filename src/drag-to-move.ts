// How far a mouse or pen moves while pressed before the press becomes a drag.
const DRAG_DISTANCE_PX = 5;

// How long a touch rests on an item before it picks the item up. A touch
// moving sooner is a swipe, which scrolls the page as it would anywhere.
const TOUCH_HOLD_MS = 250;

const GLIDE_MS = 200;

// Within this of the window's top or bottom, a drag scrolls the page by up to
// a step a frame, the step growing as the pointer nears the edge.
const SCROLL_EDGE_PX = 48;
const SCROLL_STEP_PX = 16;

// The item picked up, which the page draws as held.
const HELD_CLASS = 'tiptap-dragged';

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

// Where an item is laid out or drawn, from the list's top left corner.
interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Row {
  top: number;
  bottom: number;
  items: HTMLElement[];
}

interface Press {
  pointerId: number;
  item: HTMLElement;
  isTouch: boolean;
  startX: number;
  startY: number;
  x: number;
  y: number;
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
  // Where each item is laid out with this one at `to`.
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
 * order. An item is picked up by a mouse or pen moving while pressed on it, or
 * by a touch resting on it a moment. As it passes over the others, the list
 * is laid out with it in the place it would take, and they glide there,
 * growing or shrinking where the layout sizes them by the items beside them,
 * as a gallery's rows do; the item held keeps the size it was picked up at.
 * Let go, it settles in the room made for it. Dragged off the list, room is
 * made for it in its own place again, and Escape puts it back there too.
 *
 * The list is laid out in another order by its items' `order`, which a flex or
 * grid layout follows, rather than by moving them: the nodes are the editor's,
 * moved by `onMove` once the item has moved in the document.
 *
 * A press on an item is the list's own, a mouse's or pen's kept from the
 * browser, which would select text from it as it moves or drag the picture
 * under it away. Let go without dragging, it is `onClick`'s, a tap's too:
 * the editor ignores the mouse's events a touch sends, and the browser
 * selects no picture of itself. Near the window's top or bottom, a drag
 * scrolls the window, not an element the list scrolls inside.
 *
 * Returns what stops it.
 */
export function dragToMove(
  list: HTMLElement,
  { onMove, onClick, canDrag }: DragToMoveOptions
) {
  const document = list.ownerDocument;
  const window = document.defaultView!;
  let press: Press | undefined;
  let drag: Drag | undefined;
  let holdTimer: number | undefined;
  let scrollFrame: number | undefined;
  const glides = new Map<HTMLElement, Animation>();
  // Each item raised over the others, and its own inline `position`.
  const ownPositions = new Map<HTMLElement, string>();

  const takeHold = (event: PointerEvent) => {
    const target = event.target as Element;
    const item = [...list.children].find((child) => child.contains(target)) as
      | HTMLElement
      | undefined;
    const isModified =
      event.shiftKey || event.ctrlKey || event.metaKey || event.altKey;

    if (
      press ||
      !event.isPrimary ||
      event.button !== 0 ||
      isModified ||
      !item ||
      !canDrag()
    ) {
      return;
    }

    press = {
      pointerId: event.pointerId,
      item,
      isTouch: event.pointerType === 'touch',
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY
    };

    // Held, an item is neither selected nor offered for copying.
    item.style.setProperty('user-select', 'none');
    item.style.setProperty('-webkit-user-select', 'none');
    item.style.setProperty('-webkit-touch-callout', 'none');

    window.addEventListener('pointermove', movePointer);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    document.addEventListener('keydown', cancelOnEscape, true);

    if (press.isTouch) {
      window.addEventListener('touchmove', keepPageStill, { passive: false });
      window.addEventListener('contextmenu', keepMenuShut);
      holdTimer = window.setTimeout(pickUp, TOUCH_HOLD_MS);
    }
  };

  // The mouse's press that follows the pointer's, which a touch sends only
  // once it is lifted.
  const keepPressFromBrowser = (event: MouseEvent) => {
    if (press && !press.isTouch) {
      event.preventDefault();
    }
  };

  // A picture inside an item is never the browser's to drag away.
  const keepPictureInPlace = (event: DragEvent) => {
    event.preventDefault();
  };

  const movePointer = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointerId) return;

    press.x = event.clientX;
    press.y = event.clientY;

    if (drag) {
      follow();
    } else if (
      Math.hypot(press.x - press.startX, press.y - press.startY) >=
      DRAG_DISTANCE_PX
    ) {
      if (press.isTouch) {
        letGo();
      } else {
        pickUp();
      }
    }
  };

  const pickUp = () => {
    if (!press) return;

    const { item } = press;
    const items = [...list.children] as HTMLElement[];
    const from = items.indexOf(item);

    if (from === -1) {
      letGo();
      return;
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
      holdX: press.startX - left,
      holdY: press.startY - top,
      scaleX: box.width / list.offsetWidth || 1,
      scaleY: box.height / list.offsetHeight || 1
    };

    item.classList.add(HELD_CLASS);
    raise(item);
    layOut(drag);

    window.addEventListener('scroll', follow, { capture: true, passive: true });
    scrollFrame = window.requestAnimationFrame(scrollNearEdge);
    follow();
  };

  const follow = () => {
    if (!press || !drag) return;

    if (!isIntact(drag, list)) {
      abandon();
      return;
    }

    const box = list.getBoundingClientRect();
    const left = press.x - drag.holdX - box.left;
    const top = press.y - drag.holdY - box.top;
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
      glide(each, seenAt.get(each)!, current.boxes.get(each)!, current);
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

  // An item drawn where it was seen, then gliding to where it is laid out: an
  // animation of its own rather than a transition, which would take the place
  // of any the page gives it.
  const glide = (
    item: HTMLElement,
    start: Box,
    end: Box,
    scale: { scaleX: number; scaleY: number },
    onEnd?: () => void
  ) => {
    if (isAlike(start, end)) {
      onEnd?.();
      return;
    }

    const animation = item.animate(
      [
        { transformOrigin: '0 0', transform: transformFor(start, end, scale) },
        { transformOrigin: '0 0', transform: 'none' }
      ],
      { duration: GLIDE_MS, easing: 'ease' }
    );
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

  const scrollNearEdge = () => {
    if (!press) return;

    const { y } = press;
    const bottomEdge = window.innerHeight - SCROLL_EDGE_PX;
    const into =
      y < SCROLL_EDGE_PX ? y - SCROLL_EDGE_PX : Math.max(0, y - bottomEdge);

    if (into !== 0) {
      const speed = Math.max(-1, Math.min(1, into / SCROLL_EDGE_PX));

      window.scrollBy({ top: speed * SCROLL_STEP_PX, behavior: 'instant' });
    }

    scrollFrame = window.requestAnimationFrame(scrollNearEdge);
  };

  const release = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointerId) return;

    if (drag) {
      settle(drag.to);
      return;
    }

    const { item } = press;
    letGo();

    if (item.parentElement === list) {
      onClick([...list.children].indexOf(item));
    }
  };

  const cancel = () => {
    if (drag) {
      settle(drag.from);
    } else {
      letGo();
    }
  };

  const cancelOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !drag) return;

    event.preventDefault();
    event.stopPropagation();
    settle(drag.from);
  };

  // A touch that has picked an item up drags it rather than scroll the page.
  const keepPageStill = (event: TouchEvent) => {
    if (drag) event.preventDefault();
  };

  // A touch resting long enough to pick an item up can be long enough for
  // the browser to open its own menu.
  const keepMenuShut = (event: Event) => {
    event.preventDefault();
  };

  // Let go, the items glide from where they are seen to where they are laid
  // out once `onMove` has drawn the list again: in the new order, or in the
  // old one where the item goes back to its place.
  const settle = (to: number) => {
    if (!press || !drag) return;

    const current = drag;

    if (!isIntact(current, list)) {
      abandon();
      return;
    }

    const box = list.getBoundingClientRect();
    const seenAt = new Map(
      orderWith(current, current.from).map((each) => [each, boxOf(each, box)])
    );

    current.item.classList.remove(HELD_CLASS);
    letGo();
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
      glide(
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
    drag?.item.classList.remove(HELD_CLASS);
    letGo();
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

  const letGo = () => {
    if (press) {
      press.item.style.removeProperty('user-select');
      press.item.style.removeProperty('-webkit-user-select');
      press.item.style.removeProperty('-webkit-touch-callout');
    }

    window.clearTimeout(holdTimer);

    if (scrollFrame !== undefined) {
      window.cancelAnimationFrame(scrollFrame);
    }

    window.removeEventListener('pointermove', movePointer);
    window.removeEventListener('pointerup', release);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('blur', cancel);
    window.removeEventListener('scroll', follow, { capture: true });
    window.removeEventListener('touchmove', keepPageStill);
    window.removeEventListener('contextmenu', keepMenuShut);
    document.removeEventListener('keydown', cancelOnEscape, true);

    press = undefined;
    drag = undefined;
  };

  list.addEventListener('pointerdown', takeHold);
  list.addEventListener('mousedown', keepPressFromBrowser);
  list.addEventListener('dragstart', keepPictureInPlace);

  return () => {
    list.removeEventListener('pointerdown', takeHold);
    list.removeEventListener('mousedown', keepPressFromBrowser);
    list.removeEventListener('dragstart', keepPictureInPlace);
    letGo();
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

function boxOf(item: HTMLElement, list: DOMRect): Box {
  const { left, top, width, height } = item.getBoundingClientRect();

  return { left: left - list.left, top: top - list.top, width, height };
}

// The transform that draws an item laid out in `box` at `drawnAt` instead,
// about its top left corner.
function transformFor(
  drawnAt: Box,
  box: Box,
  { scaleX, scaleY }: { scaleX: number; scaleY: number }
) {
  const x = (drawnAt.left - box.left) / scaleX;
  const y = (drawnAt.top - box.top) / scaleY;
  const width = box.width ? drawnAt.width / box.width : 1;
  const height = box.height ? drawnAt.height / box.height : 1;

  return `translate(${x}px, ${y}px) scale(${width}, ${height})`;
}

// Within half a pixel of each other, which no one would see glide.
function isAlike(one: Box, other: Box) {
  return (
    Math.abs(one.left - other.left) < 0.5 &&
    Math.abs(one.top - other.top) < 0.5 &&
    Math.abs(one.width - other.width) < 0.5 &&
    Math.abs(one.height - other.height) < 0.5
  );
}

function nearest<T>(candidates: T[], distanceOf: (candidate: T) => number) {
  return candidates.reduce((best, each) =>
    distanceOf(each) < distanceOf(best) ? each : best
  );
}

// 0 inside the span.
function distanceFromSpan(at: number, start: number, end: number) {
  return Math.max(start - at, 0, at - end);
}
