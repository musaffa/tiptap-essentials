import { describe, expect, test } from 'vitest';
import type { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { CARD_LAYOUTS, type CardLayout } from '../src/layouts.js';
import type { SitePage } from '../src/link-card.js';
import {
  leftLinkCard,
  linkCard,
  outsetLinkCard,
  wideLinkCard
} from '../src/samples.js';
import { TiptapEssentials } from '../src/tiptap-essentials.js';
import { edit } from './support/edit.js';
import { nodeAttributes, selectNode } from './support/nodes.js';

const SITE = 'https://site.example';
const ARTICLE = `${SITE}/articles/the-harbour-reopens`;

const PAGE: SitePage = {
  href: '/articles/the-harbour-reopens',
  title: 'The harbour reopens after the storm',
  image: null,
  datetime: '2026-11-28T09:15:00.000Z',
  date: '28 November 2026'
};

// The page as it is once it has a picture.
const PICTURE = {
  src: 'https://static.example/uploads/store/article-1200.jpg',
  width: 1200,
  height: 660
};
const PICTURED: SitePage = { ...PAGE, image: PICTURE };

// A site whose own pages are its articles and its Contact page.
function isSitePage(url: string) {
  const { origin, pathname } = new URL(url, SITE);

  return origin === SITE && /^\/(contact|articles\/[^/]+)$/.test(pathname);
}

function editCards(
  content: string,
  sitePage: ((url: string) => Promise<SitePage | null>) | null = null
) {
  return edit(
    content,
    TiptapEssentials.configure({
      image: { host: 'https://static.example' },
      linkCard: { isSitePage, sitePage }
    })
  );
}

const selectCard = (editor: Editor) => selectNode(editor, 'linkCard');
const cardAttributes = (editor: Editor) => nodeAttributes(editor, 'linkCard');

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

const linked = (url: string, text = url) =>
  `<p><a href="${url}">${text}</a></p>`;

describe('link card', () => {
  test('reads each sample back and writes it out as it came', () => {
    for (const sample of [linkCard, outsetLinkCard, wideLinkCard, leftLinkCard]) {
      expect(editCards(sample).getHTML()).toBe(sample);
    }
  });

  test('reads a card of a page isSitePage refuses as a plain link', () => {
    const editor = editCards(
      linkCard.replace(
        'href="/articles/the-harbour-reopens"',
        'href="https://evil.example/articles/the-harbour-reopens"'
      )
    );

    expect(cardAttributes(editor)).toBeNull();
    expect(editor.getHTML()).toContain(
      'href="https://evil.example/articles/the-harbour-reopens">The harbour reopens after the storm'
    );
  });

  test("pastes a card of a page isSitePage refuses as a plain link, its classes and width gone", () => {
    const editor = editCards('<p></p>');
    const pasted = (window as { pasted?: boolean }).pasted;

    editor.view.pasteHTML(
      outsetLinkCard.replace(
        'href="/articles/the-harbour-reopens"',
        'href="https://evil.example/articles/the-harbour-reopens"'
      ) + '<img src="x" onerror="window.pasted = true">'
    );

    expect(editor.getHTML()).not.toMatch(/tiptap-|--tiptap-width/);
    expect(editor.getHTML()).toContain(
      'href="https://evil.example/articles/the-harbour-reopens">The harbour reopens after the storm'
    );
    expect((window as { pasted?: boolean }).pasted).toBe(pasted);
  });

  test('turns a link alone on its line, its text its URL, into a card', () => {
    const editor = inFirstLine(editCards(linked(ARTICLE)));

    expect(editor.commands.setLinkCard(PAGE)).toBe(true);
    expect(cardAttributes(editor)).toMatchObject({
      href: '/articles/the-harbour-reopens',
      title: PAGE.title,
      layout: 'wide-left',
      width: 33,
      label: 'related'
    });
    expect(editor.getHTML()).toContain(
      '<a class="tiptap-link-card tiptap-align-wide-left" href="/articles/the-harbour-reopens" style="--tiptap-width: 33%;">' +
        '<span class="tiptap-link-card-title">The harbour reopens after the storm</span>' +
        '<time datetime="2026-11-28T09:15:00.000Z">28 November 2026</time></a>'
    );

    for (const line of [
      linked(ARTICLE, 'our report'),
      `<p>See <a href="${ARTICLE}">${ARTICLE}</a></p>`,
      linked(`${SITE}/admin`)
    ]) {
      expect(inFirstLine(editCards(line)).commands.setLinkCard(PAGE)).toBe(
        false
      );
    }
  });

  test('makes a card at the layout and width its options give, at the nearest of its widths', () => {
    const made = (initialLayout: CardLayout, initialWidth: number) => {
      const editor = inFirstLine(
        edit(
          linked(ARTICLE),
          TiptapEssentials.configure({
            linkCard: { isSitePage, initialLayout, initialWidth }
          })
        )
      );
      editor.commands.setLinkCard(PAGE);
      return cardAttributes(editor);
    };

    expect(made('right', 40)).toMatchObject({ layout: 'right', width: 33 });
    expect(made('left', 100)).toMatchObject({ layout: 'center', width: null });
  });

  test('turns a card back into its link', () => {
    const editor = selectCard(editCards(outsetLinkCard));

    editor.commands.unsetLinkCard(ARTICLE);

    expect(cardAttributes(editor)).toBeNull();
    expect(editor.getHTML()).toContain(
      `<p><a target="_blank" rel="noopener noreferrer nofollow" href="${ARTICLE}">${ARTICLE}</a></p>`
    );
    expect(inFirstLine(editor).commands.setLinkCard(PAGE)).toBe(true);
  });

  test('makes a card of a link pasted alone on its line once its page is read', async () => {
    const pages: Record<string, SitePage | null> = {
      [ARTICLE]: PAGE,
      [`${SITE}/articles/draft`]: null
    };
    const paste = async (url: string, after?: (editor: Editor) => void) => {
      const editor = editCards('<p></p>', (asked) =>
        Promise.resolve(pages[asked] ?? null)
      );
      editor.view.pasteText(url);
      after?.(editor);
      await new Promise((resolve) => setTimeout(resolve));
      return editor.getHTML();
    };

    expect(await paste(ARTICLE)).toContain(
      '<a class="tiptap-link-card tiptap-align-wide-left" href="/articles/the-harbour-reopens"'
    );
    expect(await paste(`${SITE}/articles/draft`)).not.toContain(
      'tiptap-link-card'
    );
    expect(
      await paste(ARTICLE, (editor) => editor.commands.insertContent(' and more'))
    ).not.toContain('tiptap-link-card');
  });

  test('sets its layout, width and label', () => {
    const editor = selectCard(editCards(linkCard));

    editor.commands.setLinkCardLayout('left');
    expect(cardAttributes(editor)).toMatchObject({ layout: 'left', width: 50 });

    editor.commands.setLinkCardWidth(25);
    editor.commands.setLinkCardLabel('also-read');
    expect(cardAttributes(editor)).toMatchObject({
      layout: 'left',
      width: 25,
      label: 'also-read'
    });

    editor.commands.setLinkCardWidth(90);
    expect(cardAttributes(editor)).toMatchObject({
      layout: 'center',
      width: null
    });

    editor.commands.setLinkCardLayout('wide-right');
    expect(cardAttributes(editor)).toMatchObject({
      layout: 'wide-right',
      width: 50
    });
  });

  test('copies its page again, keeping its place', () => {
    const editor = selectCard(editCards(outsetLinkCard));

    editor.commands.refreshLinkCard({ ...PAGE, title: 'The harbour reopens' });
    expect(cardAttributes(editor)).toMatchObject({
      title: 'The harbour reopens',
      layout: 'outset-right',
      width: 33
    });

    expect(
      editor.commands.refreshLinkCard({ ...PAGE, href: '/articles/other' })
    ).toBe(false);
  });

  test('leaves its picture out, written and read without it under a class saying so', () => {
    const editor = selectCard(editCards(outsetLinkCard));

    expect(editor.commands.hideLinkCardImage()).toBe(true);
    expect(cardAttributes(editor)).toMatchObject({
      image: null,
      showsImage: false
    });
    expect(editor.getHTML()).toContain(
      outsetLinkCard
        .replace(/<picture>.*<\/picture>/, '')
        .replace(
          'tiptap-align-outset-right',
          'tiptap-align-outset-right tiptap-link-card-without-image'
        )
    );
    expect(editor.commands.hideLinkCardImage()).toBe(false);
    expect(
      selectCard(editCards(leftLinkCard)).commands.hideLinkCardImage()
    ).toBe(false);

    const marked = editCards(
      outsetLinkCard.replace(
        'tiptap-align-outset-right',
        'tiptap-align-outset-right tiptap-link-card-without-image'
      )
    );
    expect(marked.getHTML()).not.toContain('<picture>');
  });

  test('keeps a picture it leaves out as its page is copied again, until the page has none', () => {
    const editor = selectCard(editCards(wideLinkCard));

    editor.commands.refreshLinkCard({
      ...PICTURED,
      title: 'The harbour reopens'
    });
    expect(cardAttributes(editor)).toMatchObject({
      title: 'The harbour reopens',
      image: null,
      showsImage: false
    });

    editor.commands.refreshLinkCard(PAGE);
    expect(cardAttributes(editor)).toMatchObject({
      image: null,
      showsImage: true
    });
  });

  test('shows a picture it leaves out once its page is copied again', () => {
    const editor = selectCard(editCards(wideLinkCard));

    expect(
      editor.commands.showLinkCardImage({
        ...PICTURED,
        href: '/articles/other'
      })
    ).toBe(false);
    expect(editor.commands.showLinkCardImage(PICTURED)).toBe(true);
    expect(cardAttributes(editor)).toMatchObject({
      image: PICTURE,
      showsImage: true
    });
    expect(editor.getHTML()).toContain(
      '<a class="tiptap-link-card tiptap-align-wide-left" href="/articles/the-harbour-reopens" style="--tiptap-width: 33%;">' +
        `<picture><img src="${PICTURE.src}" alt="" width="1200" height="660"></picture>`
    );
    expect(editor.commands.showLinkCardImage(PICTURED)).toBe(false);

    const bare = selectCard(editCards(wideLinkCard));
    bare.commands.showLinkCardImage(PAGE);
    expect(cardAttributes(bare)).toMatchObject({
      image: null,
      showsImage: true
    });
  });

  test('draws its title as text', () => {
    const title = '<img src=x onerror=alert(1)>';
    const editor = inFirstLine(editCards(linked(ARTICLE)));

    editor.commands.setLinkCard({ ...PAGE, title });

    expect(editor.view.dom.querySelector('img')).toBeNull();
    expect(
      editor.view.dom.querySelector('.tiptap-link-card-title')?.textContent
    ).toBe(title);
  });

  test('draws its layout, its width and its handles on the box holding it, never on the card', () => {
    const editor = selectCard(editCards(leftLinkCard));
    const card = () =>
      editor.view.dom.querySelector<HTMLElement>('a.tiptap-link-card')!;
    const box = () => card().closest<HTMLElement>('[data-resize-container]')!;

    expect(box().classList.contains('tiptap-align-left')).toBe(true);
    expect(box().style.getPropertyValue('--tiptap-width')).toBe('50%');
    expect(card().classList.contains('tiptap-align-left')).toBe(false);
    expect(card().getAttribute('style')).toBeNull();

    for (const layout of CARD_LAYOUTS) {
      editor.commands.setLinkCardLayout(layout);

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

  test('draws the card again as its page is copied again', () => {
    const editor = selectCard(editCards(outsetLinkCard));

    editor.commands.refreshLinkCard({ ...PAGE, title: 'The harbour reopens' });

    expect(
      editor.view.dom.querySelector('.tiptap-link-card-title')?.textContent
    ).toBe('The harbour reopens');
  });
});
