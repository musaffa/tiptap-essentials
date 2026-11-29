import type { DOMOutputSpec } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import TiptapYoutube, {
  type YoutubeOptions as TiptapYoutubeOptions
} from '@tiptap/extension-youtube';

// What a body keeps of a video's frame: Tiptap writes a dozen more, each of
// them in its address as well.
const KEPT = ['src', 'title', 'width', 'height', 'allowfullscreen'];

const VIDEO_ID =
  /(?:[?&]v=|\/embed\/|youtu\.be\/|\/shorts\/|\/live\/)([\w-]{11})/;

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    titledYoutube: {
      /** Inserts a video, named by its title. */
      setYoutubeVideo: (options: {
        src: string;
        title: string;
        start?: number;
        width?: number | string;
        height?: number | string;
      }) => ReturnType;
    };
  }
}

/**
 * Tiptap's YouTube video, named by a title, which a page names its thumbnail
 * and its player by. The editor draws it as its thumbnail: drawing the player
 * would load YouTube's for every video as the editor opens. Read as well from
 * the frame 1.x wrote, a bare `<iframe>` of a YouTube address.
 */
export interface YoutubeOptions extends TiptapYoutubeOptions {
  /**
   * Told how many videos a paste lost for having no title: a frame copied
   * from a page, which the editor would draw with no name.
   */
  onVideosRefused: ((count: number) => void) | null;
}

export const Youtube = TiptapYoutube.extend<YoutubeOptions>({
  addOptions() {
    return { ...this.parent!(), onVideosRefused: null };
  },

  addProseMirrorPlugins() {
    const { onVideosRefused } = this.options;

    return [
      ...(this.parent?.() ?? []),
      new Plugin({
        key: new PluginKey('videosRefused'),
        props: {
          // Read into a document of its own, as every paste is.
          transformPastedHTML(html) {
            const pasted = new DOMParser().parseFromString(html, 'text/html');
            const untitled = Array.from(
              pasted.querySelectorAll('iframe[src]')
            ).filter(
              (frame) =>
                VIDEO_ID.test(frame.getAttribute('src') ?? '') &&
                !frame.getAttribute('title')?.trim()
            );

            if (untitled.length === 0) {
              return html;
            }

            for (const frame of untitled) {
              (frame.closest('[data-youtube-video]') ?? frame).remove();
            }
            onVideosRefused?.(untitled.length);

            return pasted.documentElement.outerHTML;
          }
        }
      })
    ];
  },

  addAttributes() {
    return {
      ...this.parent?.(),
      title: { default: null }
    };
  },

  parseHTML() {
    return [
      ...(this.parent?.() ?? []),
      {
        tag: 'iframe[src]',
        getAttrs: (element) =>
          element
            .getAttribute('src')
            ?.startsWith('https://www.youtube.com/embed/')
            ? null
            : false
      }
    ];
  },

  renderHTML(props) {
    const [tag, box, [, frame]] = this.parent!(props) as [
      string,
      Record<string, unknown>,
      [string, Record<string, unknown>]
    ];
    const kept = Object.fromEntries(
      Object.entries(frame).filter(([name]) => KEPT.includes(name))
    );

    return [tag, box, ['iframe', kept]] satisfies DOMOutputSpec;
  },

  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      dom.setAttribute('data-youtube-video', '');

      const thumbnail = dom.appendChild(document.createElement('img'));
      const id = VIDEO_ID.exec(String(node.attrs['src'] ?? ''))?.[1];
      if (id) {
        thumbnail.setAttribute('src', `https://i.ytimg.com/vi/${id}/hqdefault.jpg`);
      }
      thumbnail.setAttribute('alt', String(node.attrs['title'] ?? ''));

      return { dom };
    };
  }
});
