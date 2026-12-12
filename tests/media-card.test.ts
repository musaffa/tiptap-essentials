import { describe, expect, test } from 'vitest';
import type { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import {
  FIGURE_LAYOUTS,
  SIZED_FIGURE_LAYOUTS,
  type FigureLayout
} from '../src/layouts.js';
import type { MediaAttributes } from '../src/media-card.js';
import {
  facebookPost,
  facebookVideo,
  instagramPost,
  instagramReel,
  leftVideo,
  tiktokPhotoPost,
  tiktokVideo,
  video,
  xPost,
  youtubeShort
} from '../src/samples.js';
import { TiptapEssentials } from '../src/tiptap-essentials.js';
import { edit } from './support/edit.js';
import { nodeAttributes, selectNode } from './support/nodes.js';

const ATTACK = '<img src=x onerror="alert(1)">';

const TALK: MediaAttributes = {
  kind: 'youtube',
  href: 'https://www.youtube.com/watch?v=M7lc1UVf-VE&t=90',
  title: 'A talk'
};

// Each other site's sample, as the card it is put in as.
const POSTS: [string, MediaAttributes][] = [
  [
    facebookVideo,
    {
      kind: 'facebook-video',
      href: 'https://www.facebook.com/facebook/videos/10153231379946729/',
      title: 'A video'
    }
  ],
  [
    facebookPost,
    {
      kind: 'facebook-post',
      href: 'https://www.facebook.com/shinytoyguns/posts/207301635950596/',
      title: 'A post'
    }
  ],
  [
    instagramReel,
    {
      kind: 'instagram',
      href: 'https://www.instagram.com/reel/CNQceozHg0X/',
      title: 'A reel'
    }
  ],
  [
    instagramPost,
    {
      kind: 'instagram',
      href: 'https://www.instagram.com/p/rIHkdktRZU/',
      title: 'A photo'
    }
  ],
  [
    tiktokVideo,
    {
      kind: 'tiktok',
      href: 'https://www.tiktok.com/@scout2015/video/6718335390845095173',
      title: 'A clip'
    }
  ],
  [
    tiktokPhotoPost,
    {
      kind: 'tiktok',
      href: 'https://www.tiktok.com/@mudfightband/photo/7380768015870151969',
      title: 'Photos'
    }
  ],
  [
    xPost,
    {
      kind: 'x-post',
      href: 'https://x.com/jack/status/20',
      title: 'A first post'
    }
  ]
];

const selectCard = (editor: Editor) => selectNode(editor, 'mediaCard');
const cardAttributes = (editor: Editor) => nodeAttributes(editor, 'mediaCard');

// The cursor at the end of the body's first line.
function inFirstLine(editor: Editor) {
  editor.view.dispatch(
    editor.state.tr.setSelection(
      TextSelection.create(
        editor.state.doc,
        1 + editor.state.doc.child(0).content.size
      )
    )
  );
  return editor;
}

describe('media card', () => {
  test('reads each sample back and writes it out as it came', () => {
    for (const sample of [
      video,
      leftVideo,
      youtubeShort,
      ...POSTS.map(([sample]) => sample)
    ]) {
      expect(edit(sample).getHTML()).toBe(sample);
    }
  });

  test("reads another site's card whose link is not of its kind as a plain link", () => {
    for (const [sample, hrefs] of [
      [
        facebookVideo,
        [
          'https://www.facebook.com/share/v/zqyX2WuyPWdTxfa7/',
          'https://fb.watch/abc123/',
          'https://m.facebook.com/facebook/videos/10153231379946729/',
          'https://www.facebook.com.evil.example/facebook/videos/10153231379946729/',
          'https://www.facebook.com/shinytoyguns/posts/207301635950596/'
        ]
      ],
      [
        facebookPost,
        [
          'https://www.facebook.com/share/p/1AbCdEfGh/',
          'https://www.facebook.com/shinytoyguns/posts/207301635950596/?ref=embed_post'
        ]
      ],
      [
        instagramPost,
        [
          'https://www.instagram.com/p/rIHkdktRZU/?igsh=abc',
          'https://www.instagram.com/jack/p/rIHkdktRZU/',
          'https://x.com/jack/status/20'
        ]
      ],
      [
        tiktokVideo,
        [
          'https://vm.tiktok.com/ZMabc123/',
          'https://www.tiktok.com/@scout2015/video/6718335390845095173?lang=en',
          'https://www.tiktok.com.evil.example/@scout2015/video/6718335390845095173'
        ]
      ],
      [
        xPost,
        [
          'https://twitter.com/jack/status/20',
          'https://x.com/jack',
          'https://x.com/jack/status/20?s=20',
          'http://x.com/jack/status/20'
        ]
      ]
    ] as const) {
      for (const href of hrefs) {
        const editor = edit(sample.replace(/href="[^"]*"/, `href="${href}"`));

        expect(cardAttributes(editor)).toBeNull();
      }
    }
  });

  test('titles a card with no words by what it holds', () => {
    const titleOf = (sample: string) =>
      cardAttributes(edit(sample.replace(/>[^<]*<\/a>$/, '></a>')))?.['title'];

    expect(titleOf(instagramReel)).toBe('Instagram reel');
    expect(titleOf(instagramPost)).toBe('Instagram post');
    expect(titleOf(tiktokPhotoPost)).toBe('TikTok photo post');
    expect(titleOf(xPost)).toBe('X post');
  });

  test('reads a card whose link is not of its kind as a plain link', () => {
    for (const href of [
      'https://evil.example/watch?v=M7lc1UVf-VE',
      'https://www.youtube.com/watch?v=M7lc1UVf-VE&amp;list=PL1',
      'http://www.youtube.com/watch?v=M7lc1UVf-VE'
    ]) {
      const editor = edit(video.replace(/href="[^"]*"/, `href="${href}"`));

      expect(cardAttributes(editor)).toBeNull();
      expect(editor.getHTML()).toContain('>A talk</a>');
    }
  });

  test('pastes a card whose link is not of its kind as the plain link of its words, its classes and width gone', () => {
    const editor = edit('<p></p>');
    const pasted = (window as { pasted?: boolean }).pasted;

    editor.view.pasteHTML(
      leftVideo.replace(
        'https://www.youtube.com/watch?v=M7lc1UVf-VE',
        'https://evil.example/watch?v=M7lc1UVf-VE'
      ) + '<img src="x" onerror="window.pasted = true">'
    );

    expect(editor.getHTML()).not.toMatch(/tiptap-|--tiptap-width/);
    expect(editor.getHTML()).toContain(
      'href="https://evil.example/watch?v=M7lc1UVf-VE">A talk</a>'
    );
    expect((window as { pasted?: boolean }).pasted).toBe(pasted);
  });

  test("reads Tiptap's YouTube video and 1.x's frame as a card, from where it starts, its title kept", () => {
    const tiptaps = edit(
      '<div data-youtube-video=""><iframe width="640" height="480" allowfullscreen="true" ' +
        'src="https://www.youtube.com/embed/M7lc1UVf-VE?start=90&amp;rel=1" title="A talk"></iframe></div>'
    );
    const ones = edit(
      '<p><iframe src="https://www.youtube.com/embed/M7lc1UVf-VE?start=90" title="A talk" ' +
        'style="width: 100%; aspect-ratio: 1200 / 660; border: 0;" loading="lazy" ' +
        'allow="autoplay" allowfullscreen="true"></iframe></p>'
    );

    expect(tiptaps.getHTML()).toBe(video);
    expect(ones.getHTML()).toContain(video);
  });

  test('titles a frame read without one "YouTube video"', () => {
    const editor = edit(
      '<iframe src="https://www.youtube.com/embed/M7lc1UVf-VE"></iframe>'
    );

    expect(cardAttributes(editor)).toMatchObject({
      href: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
      title: 'YouTube video'
    });
  });

  test('reads a frame from anywhere else as nothing', () => {
    const html = edit(
      '<p>a</p><iframe src="https://evil.example/embed/M7lc1UVf-VE" title="A talk"></iframe>'
    ).getHTML();

    expect(html).toBe('<p>a</p>');
  });

  test('leaves out a pasted YouTube frame with no title, and tells how many by site', () => {
    const refused: unknown[] = [];
    const editor = edit(
      '<p>a</p>',
      TiptapEssentials.configure({
        mediaCard: { onMediaRefused: (counts) => refused.push(counts) }
      })
    );

    editor.view.pasteHTML(
      '<iframe src="https://www.youtube.com/embed/M7lc1UVf-VE"></iframe>' +
        '<div data-youtube-video=""><iframe src="https://www.youtube-nocookie.com/embed/M7lc1UVf-VE"></iframe></div>' +
        '<iframe src="https://www.youtube.com/embed/M7lc1UVf-VE" title="A talk"></iframe>'
    );

    expect(refused).toEqual([{ youtube: 2 }]);
    expect(editor.getHTML().match(/tiptap-media-card /g)).toHaveLength(1);
    expect(editor.getHTML()).toContain('>A talk</a>');
  });

  test("leaves out every other site's pasted frames and embed code, and tells how many by site", () => {
    const refused: unknown[] = [];
    const editor = edit(
      '<p>a</p>',
      TiptapEssentials.configure({
        mediaCard: { onMediaRefused: (counts) => refused.push(counts) }
      })
    );
    const pasted = (window as { pasted?: boolean }).pasted;

    editor.view.pasteHTML(
      '<iframe src="https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Ffacebook%2Fvideos%2F10153231379946729%2F" title="A video"></iframe>' +
        '<div class="fb-post" data-href="https://www.facebook.com/shinytoyguns/posts/207301635950596/">' +
        '<blockquote cite="https://www.facebook.com/shinytoyguns/posts/207301635950596/" class="fb-xfbml-parse-ignore"><p>Facebook words</p></blockquote></div>' +
        '<blockquote class="instagram-media" data-instgrm-permalink="https://www.instagram.com/p/rIHkdktRZU/">' +
        '<a href="https://www.instagram.com/p/rIHkdktRZU/">Instagram words</a></blockquote>' +
        '<iframe class="instagram-media" src="https://www.instagram.com/p/rIHkdktRZU/embed/captioned/"></iframe>' +
        '<blockquote class="tiktok-embed" cite="https://www.tiktok.com/@scout2015/video/6718335390845095173" data-video-id="6718335390845095173">' +
        '<section><a href="https://www.tiktok.com/@scout2015">TikTok words</a></section></blockquote>' +
        '<iframe src="https://www.tiktok.com/player/v1/6718335390845095173"></iframe>' +
        '<blockquote class="twitter-tweet"><p>X words<img src="x" onerror="window.pasted = true"></p>' +
        '&mdash; jack (@jack) <a href="https://twitter.com/jack/status/20">March 21, 2006</a></blockquote>' +
        '<iframe src="https://platform.twitter.com/embed/Tweet.html?id=20"></iframe>'
    );

    expect(refused).toEqual([{ facebook: 2, instagram: 2, tiktok: 2, x: 2 }]);
    expect(editor.getText()).not.toMatch(/words/);
    expect(editor.getHTML()).not.toMatch(/<iframe|<blockquote/);
    expect((window as { pasted?: boolean }).pasted).toBe(pasted);
  });

  test("puts a card in at the cursor, splitting the text there, at the column's whole width", () => {
    const editor = edit('<p>Before after</p>');
    editor.commands.setTextSelection(8);

    expect(editor.commands.insertMediaCard(TALK)).toBe(true);
    expect(editor.getHTML()).toBe(`<p>Before </p>${video}<p>after</p>`);
  });

  test('puts a card in at the layout and width its options give', () => {
    const inserted = (initialLayout: FigureLayout, initialWidth: number) => {
      const editor = edit(
        '<p>Text</p>',
        TiptapEssentials.configure({
          mediaCard: { initialLayout, initialWidth }
        })
      );
      editor.commands.insertMediaCard(TALK);
      return cardAttributes(editor);
    };

    expect(inserted('left', 40)).toMatchObject({ layout: 'left', width: 33 });
    expect(inserted('wide', 50)).toMatchObject({ layout: 'wide', width: null });
  });

  test("puts a card in of each other site's kind", () => {
    for (const [sample, card] of POSTS) {
      const editor = edit('<p></p>');

      expect(editor.commands.insertMediaCard(card)).toBe(true);
      expect(editor.getHTML()).toContain(sample);
    }
  });

  test('puts no card in of a link not of its kind, or with no title', () => {
    for (const card of [
      { ...TALK, href: 'https://evil.example/watch?v=M7lc1UVf-VE' },
      { ...TALK, href: 'https://youtu.be/M7lc1UVf-VE' },
      { ...TALK, title: '  ' },
      { ...TALK, href: 'https://x.com/jack/status/20' },
      { kind: 'x-post', href: TALK.href, title: 'A talk' } as const,
      {
        kind: 'instagram',
        href: 'https://www.instagram.com/reel/CNQceozHg0X/?igsh=abc',
        title: 'A reel'
      } as const
    ]) {
      const editor = edit('<p>Text</p>');

      expect(editor.commands.insertMediaCard(card)).toBe(false);
      expect(cardAttributes(editor)).toBeNull();
    }
  });

  test('turns a link alone on its line, whatever its words and its form, into the card given', () => {
    for (const line of [
      '<p><a href="https://youtu.be/M7lc1UVf-VE?t=90">our talk</a></p>',
      '<p><a href="https://www.youtube.com/watch?v=M7lc1UVf-VE">https://www.youtube.com/watch?v=M7lc1UVf-VE</a></p>'
    ]) {
      const editor = inFirstLine(edit(line));

      expect(editor.commands.setMediaCard(TALK)).toBe(true);
      expect(editor.getHTML()).toBe(`${video}<p></p>`);
    }

    for (const [sample, card] of POSTS) {
      const editor = inFirstLine(
        edit(`<p><a href="${card.href}">${card.href}</a></p>`)
      );

      expect(editor.commands.setMediaCard(card)).toBe(true);
      expect(editor.getHTML()).toBe(`${sample}<p></p>`);
    }

    const sharing = inFirstLine(
      edit('<p>See <a href="https://youtu.be/M7lc1UVf-VE">our talk</a></p>')
    );
    expect(sharing.commands.setMediaCard(TALK)).toBe(false);
    expect(cardAttributes(sharing)).toBeNull();
  });

  test('turns a card into the link of its title', () => {
    const editor = selectCard(edit(leftVideo));

    expect(editor.commands.unsetMediaCard()).toBe(true);
    expect(cardAttributes(editor)).toBeNull();
    expect(editor.getHTML()).toMatch(
      /^<p><a [^>]*href="https:\/\/www\.youtube\.com\/watch\?v=M7lc1UVf-VE">A talk<\/a><\/p>/
    );
    expect(editor.commands.setMediaCard(TALK)).toBe(true);
  });

  test("sets each of a figure's layouts, and a width at the nearest step where one sizes it", () => {
    const editor = selectCard(edit(video));

    for (const layout of FIGURE_LAYOUTS) {
      editor.commands.setMediaCardLayout(layout);
      editor.commands.setMediaCardWidth(40);

      expect(cardAttributes(editor)).toMatchObject({
        layout,
        width: SIZED_FIGURE_LAYOUTS.includes(layout) ? 33 : null
      });
    }

    editor.commands.setMediaCardLayout('left');
    editor.commands.setMediaCardWidth(100);
    expect(cardAttributes(editor)).toMatchObject({
      layout: 'center',
      width: null
    });

    editor.commands.deleteMediaCard();
    expect(cardAttributes(editor)).toBeNull();
  });

  test('draws its layout, its width and its handles on the box holding it, never on the card', () => {
    const editor = selectCard(edit(leftVideo));
    const card = () =>
      editor.view.dom.querySelector<HTMLElement>('a.tiptap-media-card')!;
    const box = () => card().closest<HTMLElement>('[data-resize-container]')!;

    expect(box().classList.contains('tiptap-align-left')).toBe(true);
    expect(box().style.getPropertyValue('--tiptap-width')).toBe('50%');
    expect(card().classList.contains('tiptap-align-left')).toBe(false);
    expect(card().getAttribute('style')).toBeNull();

    for (const layout of SIZED_FIGURE_LAYOUTS) {
      editor.commands.setMediaCardLayout(layout);

      expect(
        [...box().classList].filter((name) => name.startsWith('tiptap-align-'))
      ).toEqual([`tiptap-align-${layout}`]);
      expect(
        [...box().querySelectorAll('[data-resize-handle]')].map((handle) =>
          handle.getAttribute('data-resize-handle')
        )
      ).toEqual(['left', 'right']);
    }
  });

  test("draws a card as its video's thumbnail, named by its title, a Short's box upright", () => {
    const view = edit(`${video}${youtubeShort}`).view.dom;
    const [talk, short] = view.querySelectorAll<HTMLElement>(
      'a.tiptap-media-card'
    );
    const thumbnail = talk!.querySelector('img');
    const isUpright = (card: HTMLElement) =>
      card
        .closest('[data-resize-container]')!
        .classList.contains('tiptap-media-card-upright');

    expect(view.querySelector('iframe')).toBeNull();
    expect(thumbnail?.getAttribute('src')).toBe(
      'https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg'
    );
    expect(thumbnail?.getAttribute('alt')).toBe('A talk');
    expect(isUpright(talk!)).toBe(false);
    expect(isUpright(short!)).toBe(true);
  });

  test("draws another site's card as its placeholder: what it holds above its title, an upright video's box upright", () => {
    const view = edit(POSTS.map(([sample]) => sample).join('')).view.dom;
    const drawn = [
      ...view.querySelectorAll<HTMLElement>('a.tiptap-media-card')
    ].map((card) => ({
      kind: card.querySelector('.tiptap-media-card-kind')?.textContent,
      title: card.querySelector('.tiptap-media-card-title')?.textContent,
      upright: card
        .closest('[data-resize-container]')!
        .classList.contains('tiptap-media-card-upright')
    }));

    expect(view.querySelector('img, iframe')).toBeNull();
    expect(drawn).toEqual([
      { kind: 'Facebook video', title: 'A video', upright: false },
      { kind: 'Facebook post', title: 'A post', upright: false },
      { kind: 'Instagram reel', title: 'A reel', upright: false },
      { kind: 'Instagram post', title: 'A photo', upright: false },
      { kind: 'TikTok video', title: 'A clip', upright: true },
      { kind: 'TikTok photo post', title: 'Photos', upright: true },
      { kind: 'X post', title: 'A first post', upright: false }
    ]);
    expect(view.textContent).not.toMatch(/Press/);
  });

  test("stands a Facebook reel's box upright", () => {
    const view = edit(
      facebookVideo.replace(
        /href="[^"]*"/,
        'href="https://www.facebook.com/reel/747243943617686/"'
      )
    ).view.dom;

    expect(
      view
        .querySelector('[data-resize-container]')!
        .classList.contains('tiptap-media-card-upright')
    ).toBe(true);
  });

  test('draws a title holding markup as its text', () => {
    const editor = edit('<p>Text</p>');

    editor.commands.insertMediaCard({ ...TALK, title: ATTACK });
    editor.commands.insertMediaCard({ ...POSTS[6]![1], title: ATTACK });

    expect(editor.view.dom.querySelectorAll('img')).toHaveLength(1);
    expect(editor.view.dom.querySelector('img')?.getAttribute('alt')).toBe(
      ATTACK
    );
    expect(
      editor.view.dom.querySelector('.tiptap-media-card-title')?.textContent
    ).toBe(ATTACK);
  });

  test('stands out of the tab order, and follows nothing on a click', () => {
    const editor = edit(video);
    const card = editor.view.dom.querySelector<HTMLElement>(
      'a.tiptap-media-card'
    )!;
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });

    card.dispatchEvent(click);

    expect(card.tabIndex).toBe(-1);
    expect(click.defaultPrevented).toBe(true);
  });

  test('is read as its title', () => {
    expect(edit(`<p>Before</p>${video}<p>after</p>`).getText()).toBe(
      'Before\n\nA talk\n\nafter'
    );
  });
});
