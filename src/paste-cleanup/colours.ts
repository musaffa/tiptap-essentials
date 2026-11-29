type Rgb = [number, number, number];

/** A palette's values by name, `var(--tiptap-text-red)`, and the colour each draws. */
export type Palette = Map<string, Rgb>;

export interface Palettes {
  text: Palette;
  highlight: Palette;
  /** The sizes' values by their size in pixels, the text's own left out. */
  sizes: Map<number, string>;
}

// The colours a browser or Word names rather than writes.
const NAMED: Record<string, Rgb> = {
  black: [0, 0, 0],
  white: [255, 255, 255],
  red: [255, 0, 0],
  darkred: [139, 0, 0],
  maroon: [128, 0, 0],
  green: [0, 128, 0],
  darkgreen: [0, 100, 0],
  lime: [0, 255, 0],
  blue: [0, 0, 255],
  darkblue: [0, 0, 139],
  navy: [0, 0, 128],
  teal: [0, 128, 128],
  darkcyan: [0, 139, 139],
  aqua: [0, 255, 255],
  cyan: [0, 255, 255],
  purple: [128, 0, 128],
  darkmagenta: [139, 0, 139],
  fuchsia: [255, 0, 255],
  magenta: [255, 0, 255],
  yellow: [255, 255, 0],
  olive: [128, 128, 0],
  darkyellow: [128, 128, 0],
  orange: [255, 165, 0],
  gray: [128, 128, 128],
  grey: [128, 128, 128],
  darkgray: [169, 169, 169],
  silver: [192, 192, 192],
  lightgray: [211, 211, 211]
};

const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];

/**
 * A paste's colours and sizes as the palettes' and the sizes' own. Word,
 * Google Docs and a page write colours of their own, which a body keeps only
 * from its palettes: each text colour becomes the palette's nearest, and
 * each highlight or cell colour the highlight palette's nearest, judged by
 * how far apart they look (in Oklab). A text colour nearer black or white
 * than any of the palette's is the text's own, and a highlight nearer white,
 * none: Word's black text and a page's white cells are dropped, its red text
 * and yellow highlight kept as the palette's red and yellow. A size is kept
 * only where it is one of the sizes, as a copy of the site's own page writes
 * it in pixels.
 */
export function coloursOntoPalettes(doc: Document, palettes: Palettes) {
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>('[style]'))) {
    const { style } = element;

    // A link's colour is the page's for its links, not one its author chose.
    if (style.color) {
      const color = element.closest('a')
        ? null
        : nearest(style.color, palettes.text, [BLACK, WHITE]);
      style.removeProperty('color');
      if (color) {
        style.setProperty('color', color);
      }
    }

    const background = style.backgroundColor || backgroundOf(element);
    if (background) {
      const color = nearest(background, palettes.highlight, [WHITE]);
      style.removeProperty('background-color');
      style.removeProperty('background');

      if (color && /^T[DH]$/.test(element.tagName)) {
        style.setProperty('background-color', color);
      } else if (color) {
        const mark = doc.createElement('mark');
        mark.setAttribute('data-color', color);
        mark.append(...Array.from(element.childNodes));
        element.append(mark);
      }
    }

    if (style.fontSize) {
      const pixels = /^([\d.]+)px$/.exec(style.fontSize)?.[1];
      const size = pixels
        ? palettes.sizes.get(Math.round(Number(pixels) * 2) / 2)
        : undefined;
      style.removeProperty('font-size');
      if (size) {
        style.setProperty('font-size', size);
      }
    }
  }

  // A page's highlight with no colour of its own, the browser's yellow.
  for (const mark of Array.from(doc.querySelectorAll('mark:not([data-color])'))) {
    const color = nearest('yellow', palettes.highlight, [WHITE]);
    if (color) {
      mark.setAttribute('data-color', color);
    }
  }
}

// Word writes a highlight as `background`, which a browser's style reads as
// its colour only where it is one.
function backgroundOf(element: HTMLElement) {
  const written = /(?:^|;)\s*background\s*:\s*([^;]+)/i.exec(
    element.getAttribute('style') ?? ''
  )?.[1];
  return written && rgbOf(written.trim()) ? written.trim() : '';
}

// The palette's value nearest a colour, or none where one of `apart` is
// nearer, or the colour cannot be read.
function nearest(value: string, palette: Palette, apart: Rgb[]) {
  const rgb = rgbOf(value);
  if (!rgb || palette.size === 0) {
    return null;
  }

  const lab = oklab(rgb);
  let best: string | null = null;
  let distance = Math.min(...apart.map((other) => far(lab, oklab(other))));

  for (const [name, color] of palette) {
    const away = far(lab, oklab(color));
    if (away < distance) {
      best = name;
      distance = away;
    }
  }

  return best;
}

/** A colour as written — `#c00000`, `rgb(192, 0, 0)` or `red` — in red, green and blue. */
export function rgbOf(value: string): Rgb | null {
  const color = value.trim().toLowerCase();
  const named = NAMED[color];
  if (named) {
    return named;
  }

  const hex = /^#([\da-f]{3}|[\da-f]{6})$/.exec(color)?.[1];
  if (hex) {
    const full = hex.length === 3 ? hex.replace(/./g, '$&$&') : hex;
    return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as Rgb;
  }

  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(color);
  if (rgb) {
    const alpha = rgb[4] === undefined ? 1 : parseFloat(rgb[4]) / (rgb[4].endsWith('%') ? 100 : 1);
    return alpha === 0 ? null : [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }

  return null;
}

function oklab([r, g, b]: Rgb): Rgb {
  const linear = (channel: number) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
}

function far([l1, a1, b1]: Rgb, [l2, a2, b2]: Rgb) {
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}
