import { describe, expect, test } from 'vitest';
import type { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import {
  FIGURE_LAYOUTS,
  SIZED_FIGURE_LAYOUTS,
  type FigureLayout
} from '../src/layouts.js';
import type { MediaAttributes } from '../src/media-card.js';
import { leftVideo, video, youtubeShort } from '../src/samples.js';
import { TiptapEssentials } from '../src/tiptap-essentials.js';
import { edit } from './support/edit.js';
import { nodeAttributes, selectNode } from './support/nodes.js';

const ATTACK = '<img src=x onerror="alert(1)">';

const TALK: MediaAttributes = {
  kind: 'youtube',
  href: 'https://www.youtube.com/watch?v=M7lc1UVf-VE&t=90',
  title: 'A talk'
};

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
    for (const sample of [video, leftVideo, youtubeShort]) {
      expect(edit(sample).getHTML()).toBe(sample);
    }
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

  test('puts no card in of a link not of its kind, or with no title', () => {
    for (const card of [
      { ...TALK, href: 'https://evil.example/watch?v=M7lc1UVf-VE' },
      { ...TALK, href: 'https://youtu.be/M7lc1UVf-VE' },
      { ...TALK, title: '  ' }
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

  test('draws a title holding markup as its text', () => {
    const editor = edit('<p>Text</p>');

    editor.commands.insertMediaCard({ ...TALK, title: ATTACK });

    expect(editor.view.dom.querySelectorAll('img')).toHaveLength(1);
    expect(editor.view.dom.querySelector('img')?.getAttribute('alt')).toBe(
      ATTACK
    );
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
