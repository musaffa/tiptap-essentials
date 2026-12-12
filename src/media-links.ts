/*
 * The links a media card keeps of a video or a post on another site: one form
 * for each kind, which the library reads a card by, and a site draws it and
 * checks it by. It takes in no Tiptap, so that a page drawing a body reads its
 * cards without the editor.
 */

/**
 * What a media card holds: a video of YouTube's or Facebook's, a reel among
 * Facebook's; a post of Facebook's or X's; an Instagram reel or post; or a
 * TikTok video or photo post.
 */
export type MediaKind =
  | 'youtube'
  | 'facebook-video'
  | 'facebook-post'
  | 'instagram'
  | 'tiktok'
  | 'x-post';

/** What a link a media card keeps names. */
export interface MediaLink {
  kind: MediaKind;
  /** The video's or post's id on its site: an Instagram post's code. */
  id: string;
  /** Whether it is a video, a reel among them, rather than a post. */
  isVideo: boolean;
  /** Where a YouTube video starts, in whole seconds: 0 at its start. */
  start: number;
  /**
   * Whether it stands upright: a YouTube Short, a Facebook reel, and a TikTok
   * video or photo post, which TikTok's player shows at a phone's shape.
   */
  upright: boolean;
}

// A YouTube video's watch page, from where it starts when that is past 0, and
// a Short's own page, each matched whole: a link holding anything more is no
// card's.
const YOUTUBE_VIDEO =
  /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})(?:&t=([1-9]\d*))?$/;
const YOUTUBE_SHORT = /^https:\/\/www\.youtube\.com\/shorts\/([\w-]{11})$/;

const FACEBOOK_VIDEO = {
  kind: 'facebook-video',
  isVideo: true,
  start: 0,
  upright: false
} as const;
const FACEBOOK_POST = {
  kind: 'facebook-post',
  isVideo: false,
  start: 0,
  upright: false
} as const;

// Every other kind's links, each matched whole, its id in the first group: a
// Facebook video on its page, as its watch page or by `video.php`, each a
// form Meta names a video by, and a reel, which stands upright; a Facebook
// post on its page, by its permalink, or a photo's own link; an Instagram reel
// or post; a TikTok video or photo post; and an X post.
const FORMS: [RegExp, Omit<MediaLink, 'id'>][] = [
  [
    /^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+\/videos\/(\d+)\/$/,
    FACEBOOK_VIDEO
  ],
  [/^https:\/\/www\.facebook\.com\/watch\/\?v=(\d+)$/, FACEBOOK_VIDEO],
  [/^https:\/\/www\.facebook\.com\/video\.php\?v=(\d+)$/, FACEBOOK_VIDEO],
  [
    /^https:\/\/www\.facebook\.com\/reel\/(\d+)\/$/,
    { ...FACEBOOK_VIDEO, upright: true }
  ],
  [
    /^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+\/posts\/(\d+|pfbid[A-Za-z0-9]+)\/$/,
    FACEBOOK_POST
  ],
  [
    /^https:\/\/www\.facebook\.com\/permalink\.php\?story_fbid=(\d+|pfbid[A-Za-z0-9]+)&id=[A-Za-z0-9.]+$/,
    FACEBOOK_POST
  ],
  [/^https:\/\/www\.facebook\.com\/photo\.php\?fbid=(\d+)$/, FACEBOOK_POST],
  [
    /^https:\/\/www\.instagram\.com\/reel\/([\w-]+)\/$/,
    { kind: 'instagram', isVideo: true, start: 0, upright: false }
  ],
  [
    /^https:\/\/www\.instagram\.com\/p\/([\w-]+)\/$/,
    { kind: 'instagram', isVideo: false, start: 0, upright: false }
  ],
  [
    /^https:\/\/www\.tiktok\.com\/@[\w.]+\/video\/(\d+)$/,
    { kind: 'tiktok', isVideo: true, start: 0, upright: true }
  ],
  [
    /^https:\/\/www\.tiktok\.com\/@[\w.]+\/photo\/(\d+)$/,
    { kind: 'tiktok', isVideo: false, start: 0, upright: true }
  ],
  [
    /^https:\/\/x\.com\/\w{1,15}\/status\/(\d+)$/,
    { kind: 'x-post', isVideo: false, start: 0, upright: false }
  ]
];

/** What a link a card keeps names, or none for a link no card keeps. */
export function mediaLinkOf(href: string): MediaLink | null {
  const video = YOUTUBE_VIDEO.exec(href);

  if (video) {
    return {
      kind: 'youtube',
      id: video[1]!,
      isVideo: true,
      start: Number(video[2] ?? 0),
      upright: false
    };
  }

  const short = YOUTUBE_SHORT.exec(href);

  if (short) {
    return {
      kind: 'youtube',
      id: short[1]!,
      isVideo: true,
      start: 0,
      upright: true
    };
  }

  for (const [form, link] of FORMS) {
    const id = form.exec(href)?.[1];

    if (id) {
      return { ...link, id };
    }
  }

  return null;
}

/** The link a card keeps of a YouTube video: a Short's holds no start. */
export function mediaHrefOf({
  id,
  start,
  upright
}: Pick<MediaLink, 'kind' | 'id' | 'start' | 'upright'>) {
  if (upright) {
    return `https://www.youtube.com/shorts/${id}`;
  }

  return `https://www.youtube.com/watch?v=${id}${start > 0 ? `&t=${start}` : ''}`;
}

/**
 * What a card holds, as a reader is told it above its title, and as a card
 * with no title of its own is named: "Instagram reel".
 */
export function kindNameOf({ kind, isVideo }: MediaLink) {
  switch (kind) {
    case 'youtube':
      return 'YouTube video';
    case 'facebook-video':
      return 'Facebook video';
    case 'facebook-post':
      return 'Facebook post';
    case 'instagram':
      return isVideo ? 'Instagram reel' : 'Instagram post';
    case 'tiktok':
      return isVideo ? 'TikTok video' : 'TikTok photo post';
    case 'x-post':
      return 'X post';
  }
}
