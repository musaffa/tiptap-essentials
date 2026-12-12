import {
  callOrReturn,
  getExtensionField,
  getStyleProperty,
  type Node
} from '@tiptap/core';
import type { NodeType } from '@tiptap/pm/model';

/*
 * Where a block stands beside the text: the rules a figure's layouts and a
 * link card's share. A layout is a class, `tiptap-align-left`, and a block
 * sized by a share of its column writes it as `--tiptap-width: 50%`, one of
 * the widths its node is given, none for the column's whole width.
 */

/**
 * Where a block placed by a layout can stand: the layouts it takes, those it
 * is sized in by a share of its column, and the widths it takes there, in
 * percent of its column. Its node names it in its schema, as `placement`,
 * where its node view and the drag that moves it read it.
 */
export interface Placement {
  layouts: readonly string[];
  sizedLayouts: readonly string[];
  widths: readonly number[];
}

declare module '@tiptap/core' {
  interface NodeConfig<Options, Storage> {
    /**
     * Where a block placed by a layout can stand, carried into its schema by
     * `placementInSchema`.
     */
    placement?:
      | Placement
      | ((this: {
          name: string;
          options: Options;
          storage: Storage;
        }) => Placement);
  }
}

/**
 * A node's `placement` carried into its schema: a node placed by a layout
 * reads it in as its `extendNodeSchema`, which Tiptap asks of every node.
 */
export function placementInSchema(extension: Node) {
  const context = {
    name: extension.name,
    options: extension.options,
    storage: extension.storage
  };

  return {
    placement: callOrReturn(
      getExtensionField(extension, 'placement', context)
    ) as Placement | undefined
  };
}

/** Where a node's blocks can stand, none for a node no layout places. */
export function placementOf(type: NodeType): Placement | null {
  return (type.spec['placement'] as Placement | undefined) ?? null;
}

/**
 * Where a figure stands: in its column, at its centre or floated to one side
 * with the text wrapping it; floated to one side and reaching past the column,
 * outset as far as the page's picture and wide as far as the page; or reaching
 * past the column at both ends, outset, wide to the page's width and full to
 * the window's.
 */
export type FigureLayout =
  | 'center'
  | 'left'
  | 'right'
  | 'outset-left'
  | 'outset-right'
  | 'wide-left'
  | 'wide-right'
  | 'outset'
  | 'wide'
  | 'full';

export const FIGURE_LAYOUTS: readonly FigureLayout[] = [
  'center',
  'left',
  'right',
  'outset-left',
  'outset-right',
  'wide-left',
  'wide-right',
  'outset',
  'wide',
  'full'
];

/**
 * The layouts a figure is sized in, by a share of its column: outset, wide
 * and full are as wide as what they reach.
 */
export const SIZED_FIGURE_LAYOUTS: readonly FigureLayout[] = [
  'center',
  'left',
  'right',
  'outset-left',
  'outset-right',
  'wide-left',
  'wide-right'
];

/** A figure's layout, read from its class: at its column's centre without one. */
export function figureLayoutOf(element: HTMLElement): FigureLayout {
  return (
    FIGURE_LAYOUTS.find((layout) =>
      element.classList.contains(`tiptap-align-${layout}`)
    ) ?? 'center'
  );
}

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
export function shareOf(element: HTMLElement, widths: readonly number[]) {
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

// How far past its column a block reaches, nearest first.
const REACHES = ['outset', 'wide', 'full'];

/**
 * How far past its column a layout reaches its block, as a rung counted out
 * from the column: none within it, then outset, wide and full, at a side or
 * past both ends.
 */
export function reachOf(layout: string) {
  return (
    REACHES.findIndex(
      (reach) => layout === reach || layout.startsWith(`${reach}-`)
    ) + 1
  );
}

/**
 * A sized block's width as it moves to a layout: one as wide as its column
 * set to one side is narrowed to half of it, leaving the text room to wrap
 * it.
 */
export function widthAtLayout(
  layout: string,
  width: number | null,
  widths: readonly number[]
) {
  return isAtSide(layout) && width === null
    ? keptWidth(FLOATED_WIDTH, widths)
    : width;
}

// The step nearest a width, as a block keeps it: none for its column's whole
// width.
function keptWidth(width: number, widths: readonly number[]) {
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
  widths: readonly number[]
) {
  const kept = keptWidth(width, widths);

  return {
    layout: isAtSide(layout) && kept === null ? 'center' : layout,
    width: kept
  };
}
