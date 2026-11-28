import { describe, expect, test } from 'vitest';
import type { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import type { SitePage } from '../src/link-card.js';
import {
  leftLinkCard,
  linkCard,
  outsetLinkCard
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
    for (const sample of [linkCard, outsetLinkCard, leftLinkCard]) {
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
      width: 25,
      label: 'related'
    });
    expect(editor.getHTML()).toContain(
      '<a class="tiptap-link-card tiptap-align-wide-left" href="/articles/the-harbour-reopens" style="--tiptap-width: 25%;">' +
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

  test('draws its title as text', () => {
    const title = '<img src=x onerror=alert(1)>';
    const editor = inFirstLine(editCards(linked(ARTICLE)));

    editor.commands.setLinkCard({ ...PAGE, title });

    expect(editor.view.dom.querySelector('img')).toBeNull();
    expect(
      editor.view.dom.querySelector('.tiptap-link-card-title')?.textContent
    ).toBe(title);
  });
});
