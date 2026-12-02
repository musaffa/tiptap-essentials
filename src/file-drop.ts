import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, Selection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { isFromHost } from './image.js';

export interface FileDropOptions {
  /**
   * Handed the files a drop or a paste brings, a drop having moved the cursor
   * to where they landed. Without it, files are left to the browser, as
   * ProseMirror leaves them.
   */
  onFiles: ((files: File[]) => void) | null;

  /** The image's `host`: images from anywhere else are not read. */
  host: string | null;
}

/**
 * Files dropped on the editor or pasted into it, handed over rather than read.
 *
 * Their files are what a drop or a paste means where it holds no HTML, as a
 * screenshot pasted or a photo dragged from the desktop do, or HTML holding
 * nothing but images the image's rule turns down, as Copy Image on another
 * site does: there the picture's file is the one thing in it the editor can
 * take. Any other HTML is read, its files left: a table copied from a
 * spreadsheet pastes as a table, not as the picture of it beside it.
 */
export const FileDrop = Extension.create<FileDropOptions>({
  name: 'fileDrop',

  addOptions() {
    return { onFiles: null, host: null };
  },

  addProseMirrorPlugins() {
    const { onFiles, host } = this.options;

    if (onFiles === null) {
      return [];
    }

    // Read ahead of ProseMirror, which would read the HTML of a drop or a
    // paste it is handed, and the image's rule tell of a picture refused
    // that is being handed over instead.
    return [
      new Plugin({
        key: new PluginKey('fileDrop'),
        props: {
          handleDOMEvents: {
            drop(view, event) {
              const files = view.dragging
                ? []
                : filesHandedOver(view, event.dataTransfer, host);

              if (files.length === 0) {
                return false;
              }

              event.preventDefault();
              moveCursorTo(view, event);
              onFiles(files);
              return true;
            },

            paste(view, event) {
              const files = filesHandedOver(view, event.clipboardData, host);

              if (files.length === 0) {
                return false;
              }

              event.preventDefault();
              onFiles(files);
              return true;
            }
          }
        }
      })
    ];
  }
});

function filesHandedOver(
  view: EditorView,
  transfer: DataTransfer | null,
  host: string | null
) {
  // A transfer's files, not its items: WebKit lists a pasted picture among
  // its items twice, as a file and as a string of its type.
  const files = Array.from(transfer?.files ?? []);

  if (!view.editable || files.length === 0) {
    return [];
  }

  const html = transfer?.getData('text/html') ?? '';

  return html === '' || holdsOnlyRefusedImages(html, host) ? files : [];
}

// Read into a document of its own: in one the page's document made, a
// pasted image would load, and run its `onerror`.
function holdsOnlyRefusedImages(html: string, host: string | null) {
  if (host === null) {
    return false;
  }

  const pasted = new DOMParser().parseFromString(html, 'text/html');
  const images = Array.from(pasted.querySelectorAll('img'));

  return (
    images.length > 0 &&
    images.every((img) => !isFromHost(img.closest('picture') ?? img, host)) &&
    (pasted.body.textContent ?? '').trim() === ''
  );
}

function moveCursorTo(view: EditorView, event: DragEvent) {
  const at = view.posAtCoords({ left: event.clientX, top: event.clientY });

  if (at) {
    const { tr, doc } = view.state;
    view.dispatch(tr.setSelection(Selection.near(doc.resolve(at.pos))));
  }
}
