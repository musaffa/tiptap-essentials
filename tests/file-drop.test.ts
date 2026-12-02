import type { Editor } from '@tiptap/core';
import { describe, expect, test } from 'vitest';
import { TiptapEssentials } from '../src/tiptap-essentials.js';
import { edit } from './support/edit.js';

const HOST = 'https://static.example';

const photo = new File(['jpeg'], 'photo.jpg', { type: 'image/jpeg' });

// Chrome on Linux types an OpenDocument file by no name it knows.
const notes = new File(['odt'], 'notes.odt', {
  type: 'application/octet-stream'
});

// A drop's or a paste's transfer as the browser hands it over: its files, and
// the HTML beside them, if any.
function transfer(files: File[], html = '') {
  return {
    files,
    types: [...(html ? ['text/html'] : []), ...(files.length ? ['Files'] : [])],
    getData: (type: string) => (type === 'text/html' ? html : '')
  };
}

function editHandingFiles(
  content: string,
  { onFiles = null }: { onFiles?: ((files: File[]) => void) | null } = {}
) {
  const refused: number[] = [];
  const editor = edit(
    content,
    TiptapEssentials.configure({
      image: { host: HOST, onImagesRefused: (count) => refused.push(count) },
      fileDrop: { onFiles }
    })
  );

  return { editor, refused };
}

// Dropped where `landsAt` stands: happy-dom lays nothing out, so the point
// under the pointer is the position it is handed.
function drop(editor: Editor, files: File[], landsAt: number) {
  const event = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    dataTransfer: { value: transfer(files) },
    clientX: { value: 0 },
    clientY: { value: 0 }
  });
  editor.view.posAtCoords = () => ({ pos: landsAt, inside: -1 });
  editor.view.dom.dispatchEvent(event);
  return event;
}

function paste(editor: Editor, files: File[], html = '') {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: transfer(files, html)
  });
  editor.view.dom.dispatchEvent(event);
  return event;
}

describe('file drop', () => {
  test('hands over every file a drop holds, the cursor moved to where it landed', () => {
    const handed: File[][] = [];
    const { editor } = editHandingFiles('<p>One</p><p>Two</p>', {
      onFiles: (files) => handed.push(files)
    });
    editor.commands.setTextSelection(2);

    const event = drop(editor, [photo, notes], 7);

    expect(handed).toEqual([[photo, notes]]);
    expect(editor.state.selection.from).toBe(7);
    expect(event.defaultPrevented).toBe(true);
    expect(editor.getHTML()).toBe('<p>One</p><p>Two</p>');
  });

  test('leaves a drop of the editor’s own content to ProseMirror', () => {
    const handed: File[][] = [];
    const { editor } = editHandingFiles('<p>One</p><p>Two</p>', {
      onFiles: (files) => handed.push(files)
    });
    editor.view.dragging = {
      slice: editor.state.doc.slice(1, 4),
      move: false
    };

    drop(editor, [photo], 7);

    expect(handed).toEqual([]);
  });

  test('hands over the file of a paste holding no HTML, the cursor kept', () => {
    const handed: File[][] = [];
    const { editor } = editHandingFiles('<p>One</p>', {
      onFiles: (files) => handed.push(files)
    });
    editor.commands.setTextSelection(2);

    const event = paste(editor, [photo]);

    expect(handed).toEqual([[photo]]);
    expect(editor.state.selection.from).toBe(2);
    expect(event.defaultPrevented).toBe(true);
  });

  test('reads the HTML a paste holds beside its files, the files left', () => {
    const handed: File[][] = [];
    const { editor } = editHandingFiles('<p></p>', {
      onFiles: (files) => handed.push(files)
    });

    paste(editor, [photo], '<table><tr><td>A</td><td>B</td></tr></table>');
    paste(editor, [photo], `<img src="${HOST}/a.jpg">`);

    expect(handed).toEqual([]);
    expect(editor.getHTML()).toMatch(/<td[^>]*><p>A<\/p><\/td><td[^>]*><p>B<\/p>/);
    expect(editor.getHTML()).toContain(`<img src="${HOST}/a.jpg">`);
  });

  test('hands over the files of a paste whose HTML holds only images from other sites, telling of none refused', () => {
    const handed: File[][] = [];
    const ran = (window as { ran?: boolean }).ran;
    const { editor, refused } = editHandingFiles('<p>One</p>', {
      onFiles: (files) => handed.push(files)
    });

    paste(editor, [photo], '<img src="https://other.example/a.webp" alt="A">');
    paste(editor, [photo], '<img src=x onerror="window.ran = true">');

    expect(handed).toEqual([[photo], [photo]]);
    expect(refused).toEqual([]);
    expect(editor.getHTML()).toBe('<p>One</p>');
    expect((window as { ran?: boolean }).ran).toBe(ran);
  });

  test('takes no file where nothing is handed them', () => {
    const { editor } = editHandingFiles('<p>One</p>');

    expect(paste(editor, [photo]).defaultPrevented).toBe(false);
  });
});
