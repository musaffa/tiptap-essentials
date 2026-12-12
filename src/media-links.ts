/*
 * The links a media card keeps of a video or a post on another site: one form
 * for each kind, which the library reads a card by, and a site draws it and
 * checks it by. It takes in no Tiptap, so that a page drawing a body reads its
 * cards without the editor.
 */

/** What a media card holds: a video of YouTube's. */
export type MediaKind = 'youtube';

/** What a link a media card keeps names. */
export interface MediaLink {
  kind: MediaKind;
  /** The video's id on its site. */
  id: string;
  /** Where the video starts, in whole seconds: 0 at its start. */
  start: number;
  /** Whether the video stands upright, as a YouTube Short does. */
  upright: boolean;
}

// A YouTube video's watch page, from where it starts when that is past 0, and
// a Short's own page, each matched whole: a link holding anything more is no
// card's.
const YOUTUBE_VIDEO =
  /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})(?:&t=([1-9]\d*))?$/;
const YOUTUBE_SHORT = /^https:\/\/www\.youtube\.com\/shorts\/([\w-]{11})$/;

/** What a link a card keeps names, or none for a link no card keeps. */
export function mediaLinkOf(href: string): MediaLink | null {
  const video = YOUTUBE_VIDEO.exec(href);

  if (video) {
    return {
      kind: 'youtube',
      id: video[1]!,
      start: Number(video[2] ?? 0),
      upright: false
    };
  }

  const short = YOUTUBE_SHORT.exec(href);

  return short
    ? { kind: 'youtube', id: short[1]!, start: 0, upright: true }
    : null;
}

/** The link a card keeps of a video: a Short's holds no start. */
export function mediaHrefOf({ id, start, upright }: MediaLink) {
  if (upright) {
    return `https://www.youtube.com/shorts/${id}`;
  }

  return `https://www.youtube.com/watch?v=${id}${start > 0 ? `&t=${start}` : ''}`;
}
