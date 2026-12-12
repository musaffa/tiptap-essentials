import { Node, type CommandProps } from '@tiptap/core';
import type { DOMOutputSpec, Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type Selection
} from '@tiptap/pm/state';
import { placeAfter } from './figure.js';
import {
  attributesAtWidth,
  FIGURE_LAYOUTS,
  figureLayoutOf,
  placementInSchema,
  shareOf,
  SIZED_FIGURE_LAYOUTS,
  widthAtLayout,
  type FigureLayout
} from './layouts.js';
import { linkAloneAt } from './link-alone.js';
import {
  kindNameOf,
  mediaHrefOf,
  mediaLinkOf,
  type MediaKind,
  type MediaLink
} from './media-links.js';
import { sizedBlockView } from './sized-block.js';

/** A site whose videos or posts a card holds. */
export type MediaSite = 'youtube' | 'facebook' | 'instagram' | 'tiktok' | 'x';

/** What a card is made of. */
export interface MediaAttributes {
  kind: MediaKind;
  /** Its link, in the one form a card of its kind keeps. */
  href: string;
  /** Its words, which name its video or post. */
  title: string;
}

export interface MediaCardOptions {
  /**
   * The widths a card may take, in percent of its column, as a figure's: one
   * at 100 writes no width, taking its column's, and stands at its centre.
   */
  widths: number[];

  /** Where a card put in stands. */
  initialLayout: FigureLayout;

  /**
   * The share of its column a card put in takes, in percent, held to the
   * nearest of the `widths`.
   */
  initialWidth: number;

  /**
   * Told how many of each site's videos or posts a paste left out: a YouTube
   * frame copied from another page with no title, which a card is named by,
   * and every other site's frame or embed code, which holds none.
   */
  onMediaRefused:
    ((refused: Partial<Record<MediaSite, number>>) => void) | null;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    mediaCard: {
      /**
       * Puts a card in at the cursor, as a figure goes in: after a block or
       * cells selected, and after the table, list or quote holding the
       * cursor. It stands at the `initialLayout` and `initialWidth`.
       */
      insertMediaCard: (card: MediaAttributes) => ReturnType;
      /**
       * Turns the link holding the cursor, alone on its line whatever its
       * words, into the card given, whichever link it replaces.
       */
      setMediaCard: (card: MediaAttributes) => ReturnType;
      /** Turns the card selected into a line holding the link of its title. */
      unsetMediaCard: () => ReturnType;
      /**
       * Sets the layout of the card selected, a figure's. One as wide as its
       * column set to one side, or outset, is narrowed to half of it; one set
       * outset, wide or full across takes no width.
       */
      setMediaCardLayout: (layout: FigureLayout) => ReturnType;
      /**
       * Sizes the card selected at the step of its `widths` nearest `width`,
       * in a layout a figure is sized in. One at one side sized to its
       * column's whole width moves to its centre.
       */
      setMediaCardWidth: (width: number) => ReturnType;
      deleteMediaCard: () => ReturnType;
    };
  }
}

const KINDS: readonly MediaKind[] = [
  'youtube',
  'facebook-video',
  'facebook-post',
  'instagram',
  'tiktok',
  'x-post'
];

// A YouTube player as a page embeds one, which a body Tiptap's YouTube video
// or 1.x wrote holds: read as the card of its video, from where it starts.
const YOUTUBE_PLAYER =
  /^https:\/\/www\.youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})(?:\?(.*))?$/;

// Any frame naming a YouTube video's id as YouTube's addresses do, which a
// paste leaves out where it holds no title.
const YOUTUBE_FRAME =
  /(?:[?&]v=|\/embed\/|youtu\.be\/|\/shorts\/|\/live\/)([\w-]{11})/;

// Every other site's frames, as its own embed code or script draws them,
// which a paste leaves out: no card is read from one, and its link goes in
// through the app, which asks for its title.
const SITE_FRAMES: [RegExp, MediaSite][] = [
  [
    /^(?:https?:)?\/\/(?:[\w-]+\.)?facebook\.com\/(?:v[\d.]+\/)?plugins\/(?:video|post)\.php/,
    'facebook'
  ],
  [
    /^(?:https?:)?\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(?:p|reel|tv)\/[\w-]+\/embed/,
    'instagram'
  ],
  [
    /^(?:https?:)?\/\/(?:www\.)?tiktok\.com\/(?:player\/v1|embed\/v2)\//,
    'tiktok'
  ],
  [/^(?:https?:)?\/\/platform\.(?:twitter|x)\.com\/embed\/Tweet\.html/, 'x']
];

// The markup each site's embed code holds before its script turns it into a
// frame: a quote of the post, its words and its link.
const SITE_EMBED_CODES: [string, MediaSite][] = [
  ['div.fb-post, div.fb-video', 'facebook'],
  ['blockquote.instagram-media', 'instagram'],
  ['blockquote.tiktok-embed', 'tiktok'],
  ['blockquote.twitter-tweet', 'x']
];

/**
 * A card for a video or a post on another site — YouTube, Facebook,
 * Instagram, TikTok or X: one link, to the video or post, whose text is its
 * title. A page draws a YouTube video as its thumbnail, and any other as a
 * placeholder of the site's mark, what it holds and its title, loading the
 * site's player or frame only once it is pressed; the editor draws the same,
 * and no body holds the player or the frame. It stands at the body's level
 * alone, in the `topLevel` group the document names, and takes a figure's
 * layouts and widths, as classes and `--tiptap-width: 50%`.
 *
 * Its kind is a class, `tiptap-media-card-youtube` or
 * `tiptap-media-card-instagram`, and its link is in the one form a card of
 * that kind keeps (media-links): a card whose link is not of its kind is read,
 * and pasted, as a plain link.
 */
export const MediaCard = Node.create<MediaCardOptions>({
  name: 'mediaCard',

  group: 'topLevel',

  atom: true,

  // A card is read as its title, as a reader reads it: its direction is taken
  // from it (AutoDirection), and its text copied.
  renderText({ node }) {
    return String(node.attrs['title'] ?? '');
  },

  addOptions() {
    return {
      widths: [25, 33, 50, 66, 75, 100],
      initialLayout: 'center',
      initialWidth: 100,
      onMediaRefused: null
    };
  },

  placement() {
    return {
      layouts: FIGURE_LAYOUTS,
      sizedLayouts: SIZED_FIGURE_LAYOUTS,
      widths: this.options.widths
    };
  },

  extendNodeSchema: placementInSchema,

  addAttributes() {
    const { widths } = this.options;
    const read =
      (part: keyof ReadCard) =>
      (element: HTMLElement): unknown =>
        readCard(element, widths)?.[part] ?? null;

    return {
      kind: { default: 'youtube', parseHTML: read('kind'), rendered: false },
      href: { default: '', parseHTML: read('href'), rendered: false },
      title: { default: '', parseHTML: read('title'), rendered: false },
      layout: { default: 'center', parseHTML: read('layout'), rendered: false },
      width: { default: null, parseHTML: read('width'), rendered: false }
    };
  },

  parseHTML() {
    const { widths } = this.options;

    return [
      {
        tag: 'a.tiptap-media-card',
        // Ahead of the link's own rule, which reads any `a`: a card whose
        // link is not of its kind is left to it.
        priority: 60,
        getAttrs: (element) => (readCard(element, widths) ? null : false)
      },
      {
        tag: 'iframe[src]',
        getAttrs: (element) => (readCard(element, widths) ? null : false)
      }
    ];
  },

  renderHTML({ node }) {
    const { kind, href, title, layout, width } = node.attrs as {
      kind: MediaKind;
      href: string;
      title: string;
      layout: FigureLayout;
      width: number | null;
    };
    const isOfKind = KINDS.includes(kind) && mediaLinkOf(href)?.kind === kind;

    return [
      'a',
      {
        class: `tiptap-media-card tiptap-media-card-${kind} tiptap-align-${layout}`,
        // A card given attributes directly, as content in JSON, is held to
        // its kind's links as one read from a body is.
        href: isOfKind ? href : null,
        style:
          width && SIZED_FIGURE_LAYOUTS.includes(layout)
            ? `--tiptap-width: ${width}%;`
            : null
      },
      title
    ] satisfies DOMOutputSpec;
  },

  // The card as a page draws it, a YouTube video's thumbnail named by its
  // title or another site's placeholder, inside a box its layout, its width
  // and its handles are drawn on: out of the editor's tab order, which would
  // otherwise reach its link before the menu beside the text, and opening
  // nothing on a click, which would open the video over the editor. A
  // placeholder there loads nothing on a press, which selects the card, and
  // says nothing of loading. An upright video's box stands upright, as the
  // page draws its card.
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const element = document.createElement('div');
      const drawCard = (shown: ProseMirrorNode) => {
        const { kind, href, title } = shown.attrs as MediaAttributes;
        const link = mediaLinkOf(href);
        const card = document.createElement('a');
        card.className = `tiptap-media-card tiptap-media-card-${kind}`;
        if (link?.kind === kind) {
          card.setAttribute('href', href);
        }
        card.tabIndex = -1;
        card.draggable = false;
        card.addEventListener('click', (event) => event.preventDefault());
        card.addEventListener('dragstart', (event) => event.preventDefault());

        if (kind === 'youtube') {
          const thumbnail = card.appendChild(document.createElement('img'));
          if (link?.kind === kind) {
            thumbnail.setAttribute('src', thumbnailOf(link));
          }
          thumbnail.setAttribute('alt', title);
        } else {
          const held = card.appendChild(document.createElement('span'));
          held.className = 'tiptap-media-card-kind';
          held.textContent = link?.kind === kind ? kindNameOf(link) : '';

          const named = card.appendChild(document.createElement('span'));
          named.className = 'tiptap-media-card-title';
          named.textContent = title;
        }

        element.replaceChildren(card);
      };
      drawCard(node);

      const view = sizedBlockView({
        node,
        editor,
        getPos,
        className: 'tiptap-media-card',
        element,
        redraw: (shown) => {
          drawCard(shown);
          markUpright(view.dom, shown);
        }
      });
      markUpright(view.dom, node);

      return view;
    };
  },

  addCommands() {
    const { options } = this;
    const { widths } = options;
    const change =
      (attributes: (card: ProseMirrorNode) => Record<string, unknown> | null) =>
      ({ tr, dispatch }: CommandProps) => {
        const card = mediaCardAt(tr.selection);
        const changed = card && attributes(card.node);

        if (!card || !changed) {
          return false;
        }

        if (dispatch) {
          tr.setNodeMarkup(card.pos, undefined, {
            ...card.node.attrs,
            ...changed
          });
        }

        return true;
      };

    return {
      insertMediaCard:
        (card) =>
        ({ tr, commands }) => {
          const attributes = cardAttributes(card, options);

          if (!attributes) {
            return false;
          }

          const content = { type: this.name, attrs: attributes };
          const at = placeAfter(tr.selection);

          return at === null
            ? commands.insertContent(content)
            : commands.insertContentAt(at, content);
        },

      setMediaCard:
        (card) =>
        ({ tr, dispatch }) => {
          const link = linkAloneAt(tr.selection);
          const attributes = cardAttributes(card, options);

          if (!link || !attributes) {
            return false;
          }

          if (dispatch) {
            tr.replaceWith(
              link.pos,
              link.pos + link.node.nodeSize,
              this.type.create(attributes)
            );
            tr.setSelection(NodeSelection.create(tr.doc, link.pos));
          }

          return true;
        },

      unsetMediaCard:
        () =>
        ({ tr, dispatch }) => {
          const card = mediaCardAt(tr.selection);
          const { schema } = tr.doc.type;
          const paragraph = schema.nodes['paragraph'];
          const link = schema.marks['link'];
          const title = String(card?.node.attrs['title'] ?? '');

          if (!card || !paragraph || !link || !title) {
            return false;
          }

          if (dispatch) {
            const text = schema.text(title, [
              link.create({ href: card.node.attrs['href'] })
            ]);

            tr.replaceWith(
              card.pos,
              card.pos + card.node.nodeSize,
              paragraph.create(null, text)
            );
            tr.setSelection(
              TextSelection.create(tr.doc, card.pos + 1 + title.length)
            );
          }

          return true;
        },

      setMediaCardLayout: (layout) =>
        change((card) =>
          FIGURE_LAYOUTS.includes(layout)
            ? {
                layout,
                width: SIZED_FIGURE_LAYOUTS.includes(layout)
                  ? widthAtLayout(
                      layout,
                      card.attrs['width'] as number | null,
                      widths
                    )
                  : null
              }
            : null
        ),

      setMediaCardWidth: (width) =>
        change((card) => {
          const layout = card.attrs['layout'] as FigureLayout;

          return SIZED_FIGURE_LAYOUTS.includes(layout)
            ? attributesAtWidth(layout, width, widths)
            : null;
        }),

      deleteMediaCard:
        () =>
        ({ tr, dispatch }) => {
          const card = mediaCardAt(tr.selection);

          if (!card) {
            return false;
          }

          if (dispatch) {
            tr.delete(card.pos, card.pos + card.node.nodeSize);
            tr.scrollIntoView();
          }

          return true;
        }
    };
  },

  addProseMirrorPlugins() {
    const { onMediaRefused } = this.options;

    // A pasted frame of a YouTube video with no title is left out, which no
    // card could be named by, and so is every other site's frame or embed
    // code, which holds no title; and a card whose link is not of its kind is
    // pasted as the plain link of its words, its classes, its layout among
    // them, and its width gone, which the link would otherwise keep. The
    // pasted HTML is read into a document of its own, in which a pasted image
    // neither loads nor runs its `onerror`.
    return [
      new Plugin({
        key: new PluginKey('mediaCardPaste'),
        props: {
          transformPastedHTML(html) {
            if (
              !/<iframe|<blockquote|fb-post|fb-video|tiptap-media-card/i.test(
                html
              )
            ) {
              return html;
            }

            const pasted = new DOMParser().parseFromString(html, 'text/html');
            const left: Partial<Record<MediaSite, number>> = {};
            const leaveOut = (element: Element, site: MediaSite) => {
              element.remove();
              left[site] = (left[site] ?? 0) + 1;
            };

            for (const [selector, site] of SITE_EMBED_CODES) {
              for (const code of pasted.querySelectorAll(selector)) {
                leaveOut(code, site);
              }
            }
            for (const frame of pasted.querySelectorAll('iframe[src]')) {
              const src = frame.getAttribute('src') ?? '';
              const site = SITE_FRAMES.find(([form]) => form.test(src))?.[1];

              if (site) {
                leaveOut(frame, site);
              } else if (
                YOUTUBE_FRAME.test(src) &&
                !frame.getAttribute('title')?.trim()
              ) {
                leaveOut(
                  frame.closest('[data-youtube-video]') ?? frame,
                  'youtube'
                );
              }
            }

            const refused = Array.from(
              pasted.querySelectorAll<HTMLElement>('a.tiptap-media-card')
            ).filter((card) => !linkOfCard(card));

            if (Object.keys(left).length === 0 && refused.length === 0) {
              return html;
            }

            for (const card of refused) {
              card.removeAttribute('class');
              card.removeAttribute('style');
            }
            if (Object.keys(left).length > 0) {
              onMediaRefused?.(left);
            }

            return pasted.body.innerHTML;
          }
        }
      })
    ];
  }
});

interface ReadCard extends MediaAttributes {
  layout: FigureLayout;
  width: number | null;
}

// A card as a body holds it: a link of its kind, with its kind's class, or a
// YouTube player's frame, standing in the column at its whole width, from
// where the player starts. None for anything else.
function readCard(element: HTMLElement, widths: number[]): ReadCard | null {
  if (element.tagName === 'IFRAME') {
    const [, id, query = ''] =
      YOUTUBE_PLAYER.exec(element.getAttribute('src') ?? '') ?? [];
    const start = new URLSearchParams(query).get('start') ?? '';

    if (!id) {
      return null;
    }

    const video: MediaLink = {
      kind: 'youtube',
      id,
      isVideo: true,
      start: /^\d+$/.test(start) ? Number(start) : 0,
      upright: false
    };

    return {
      kind: 'youtube',
      href: mediaHrefOf(video),
      title: element.getAttribute('title')?.trim() || kindNameOf(video),
      layout: 'center',
      width: null
    };
  }

  const link = linkOfCard(element);

  if (!link) {
    return null;
  }

  const layout = figureLayoutOf(element);

  return {
    kind: link.kind,
    href: element.getAttribute('href') ?? '',
    title: element.textContent?.trim() || kindNameOf(link),
    layout,
    width: SIZED_FIGURE_LAYOUTS.includes(layout)
      ? shareOf(element, widths)
      : null
  };
}

// What a card's link names, where it is of the kind the card's class names.
function linkOfCard(element: HTMLElement) {
  const link = mediaLinkOf(element.getAttribute('href') ?? '');

  return link && element.classList.contains(`tiptap-media-card-${link.kind}`)
    ? link
    : null;
}

// A card as it goes in, at the initial layout and width: none for a link not
// of the card's kind, or for a card with no title to name it by.
function cardAttributes(
  { kind, href, title }: MediaAttributes,
  { initialLayout, initialWidth, widths }: MediaCardOptions
) {
  const named = title.trim();

  if (mediaLinkOf(href)?.kind !== kind || !named) {
    return null;
  }

  return {
    kind,
    href,
    title: named,
    ...(SIZED_FIGURE_LAYOUTS.includes(initialLayout)
      ? attributesAtWidth(initialLayout, initialWidth, widths)
      : { layout: initialLayout, width: null })
  };
}

function markUpright(box: HTMLElement, card: ProseMirrorNode) {
  box.classList.toggle(
    'tiptap-media-card-upright',
    mediaLinkOf(String(card.attrs['href']))?.upright === true
  );
}

function mediaCardAt(selection: Selection) {
  return selection instanceof NodeSelection &&
    selection.node.type.name === 'mediaCard'
    ? { pos: selection.from, node: selection.node }
    : null;
}

// A video's thumbnail as YouTube serves it, 480 by 360, which holds a Short
// upright in its middle.
function thumbnailOf({ id }: MediaLink) {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}
