import { getStyleProperty } from '@tiptap/core';

/*
 * Where a block stands beside the text: the rules a figure's layouts and a
 * link card's share. A layout is a class, `tiptap-align-left`, and a block
 * sized by a share of its column writes it as `--tiptap-width: 50%`, one of
 * the widths its node is given, none for the column's whole width.
 */

/**
 * Where a card stands, a link card or a file card: in its column, at its
 * centre or floated to one side with the text wrapping it, or floated to one
 * side and reaching past the column, outset as far as the page's picture and
 * wide as far as the page, as a figure does.
 */
export type CardLayout =
  | 'center'
  | 'left'
  | 'right'
  | 'outset-left'
  | 'outset-right'
  | 'wide-left'
  | 'wide-right';

export const CARD_LAYOUTS: readonly CardLayout[] = [
  'center',
  'left',
  'right',
  'outset-left',
  'outset-right',
  'wide-left',
  'wide-right'
];

/** A card's layout, read from its class: at its column's centre without one. */
export function cardLayoutOf(element: HTMLElement): CardLayout {
  return (
    CARD_LAYOUTS.find((layout) =>
      element.classList.contains(`tiptap-align-${layout}`)
    ) ?? 'center'
  );
}

// What a block as wide as its column is narrowed to as it is set to one side
// of it, leaving the text room to wrap it.
const FLOATED_WIDTH = 50;

/**
 * A block's width as a body writes it, `--tiptap-width: 50%`, a share of its
 * column: only one of the widths, and none for the column's whole width, which
 * is written as none.
 */
export function shareOf(element: HTMLElement, widths: number[]) {
  const width = Number(
    /^(\d+)%$/.exec(getStyleProperty(element, '--tiptap-width') ?? '')?.[1]
  );

  return widths.includes(width) && width < 100 ? width : null;
}

/** Whether a layout floats its block to one side, within its column or out. */
export function isAtSide(layout: string) {
  return [
    'left',
    'right',
    'outset-left',
    'outset-right',
    'wide-left',
    'wide-right'
  ].includes(layout);
}

/**
 * A sized block's width as it moves to a layout: one as wide as its column
 * set to one side is narrowed to half of it, leaving the text room to wrap
 * it.
 */
export function widthAtLayout(
  layout: string,
  width: number | null,
  widths: number[]
) {
  return isAtSide(layout) && width === null
    ? keptWidth(FLOATED_WIDTH, widths)
    : width;
}

// The step nearest a width, as a block keeps it: none for its column's whole
// width.
function keptWidth(width: number, widths: number[]) {
  const step = widths.reduce((nearest, candidate) =>
    Math.abs(candidate - width) < Math.abs(nearest - width)
      ? candidate
      : nearest
  );

  return step >= 100 ? null : step;
}

/**
 * A sized block's layout and width as it is sized to a width. One at one side
 * sized to its column's whole width would leave the text no room beside it,
 * and moves to the centre.
 */
export function attributesAtWidth<Layout extends string>(
  layout: Layout,
  width: number,
  widths: number[]
) {
  const kept = keptWidth(width, widths);

  return {
    layout: isAtSide(layout) && kept === null ? 'center' : layout,
    width: kept
  };
}
