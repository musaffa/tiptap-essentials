/**
 * The markup the library writes for each feature, as it writes it. Its tests
 * read each back and write it out unchanged; a project storing bodies checks
 * against them that it keeps what the editor writes.
 */

export const picture =
  '<picture><source type="image/jxl" srcset="https://static.example/uploads/store/photo-300.jxl 300w" sizes="auto">' +
  '<img src="https://static.example/uploads/store/photo-1200.jpg" alt="A harbour" width="1200" height="800" ' +
  'srcset="https://static.example/uploads/store/photo-300.jpg 300w" sizes="auto" loading="lazy"></picture>';

// A photo as a figure holds it.
const photo = (alt: string) =>
  '<picture><source type="image/jxl" srcset="https://static.example/uploads/store/photo-300.jxl 300w" sizes="auto">' +
  `<img src="https://static.example/uploads/store/photo-1200.jpg" alt="${alt}" width="1200" height="800" ` +
  'srcset="https://static.example/uploads/store/photo-300.jpg 300w" sizes="auto" loading="lazy"></picture>';

export const figure =
  `<figure class="tiptap-figure tiptap-align-center">${photo('Fishing boats moored at a pier')}` +
  '<figcaption><span class="tiptap-figure-caption">The harbour at dawn</span> ' +
  '<span class="tiptap-figure-credit">Jane Doe</span></figcaption></figure>';

export const leftFigure =
  '<figure class="tiptap-figure tiptap-align-left" style="--tiptap-width: 50%;">' +
  `${photo('Fishing boats moored at a pier')}` +
  '<figcaption><span class="tiptap-figure-caption">The harbour at <em>dawn</em></span> ' +
  '<span class="tiptap-figure-credit">Jane Doe</span></figcaption></figure>';

export const rightFigure =
  '<figure class="tiptap-figure tiptap-align-right" style="--tiptap-width: 33%;">' +
  `${photo('Fishing boats moored at a pier')}` +
  '<figcaption><span class="tiptap-figure-caption">The harbour at dawn</span></figcaption></figure>';

export const wideFigure =
  `<figure class="tiptap-figure tiptap-align-wide">${photo('Fishing boats moored at a pier')}` +
  '<figcaption><span class="tiptap-figure-credit">Jane Doe</span></figcaption></figure>';

export const outsetFigure =
  '<figure class="tiptap-figure tiptap-align-outset-left" style="--tiptap-width: 50%;">' +
  `${photo('Fishing boats moored at a pier')}` +
  '<figcaption><span class="tiptap-figure-caption">The harbour at dawn</span> ' +
  '<span class="tiptap-figure-credit">Jane Doe</span></figcaption></figure>';

export const fullFigure = `<figure class="tiptap-figure tiptap-align-full">${photo('Fishing boats moored at a pier')}</figure>`;

// A photo as a gallery holds it: its shape, its width over its height, and
// its credit where it has one.
const galleryPhoto = (
  alt: string,
  [width, height, ratio]: [number, number, string],
  credit?: string
) =>
  `<picture style="--tiptap-ratio: ${ratio};"${credit ? ` data-credit="${credit}"` : ''}>` +
  '<source type="image/jxl" srcset="https://static.example/uploads/store/photo-300.jxl 300w" sizes="auto">' +
  `<img src="https://static.example/uploads/store/photo-1200.jpg" alt="${alt}" width="${width}" height="${height}" ` +
  'srcset="https://static.example/uploads/store/photo-300.jpg 300w" sizes="auto" loading="lazy"></picture>';

const LANDSCAPE: [number, number, string] = [1200, 800, '1.5'];
const PORTRAIT: [number, number, string] = [800, 1200, '0.6667'];
const SQUARE: [number, number, string] = [1000, 1000, '1'];

// Its caption followed by its images' credits, each once.
export const gallery =
  '<figure class="tiptap-gallery"><div class="tiptap-gallery-images">' +
  galleryPhoto('Fishing boats moored at a pier', LANDSCAPE, 'Jane Doe') +
  galleryPhoto('A lighthouse above the harbour', PORTRAIT, 'John Roe') +
  galleryPhoto('Nets drying on the quay', SQUARE, 'Jane Doe') +
  '</div><figcaption><span class="tiptap-figure-caption">The harbour at dawn</span> ' +
  '<span class="tiptap-figure-credit">Jane Doe; John Roe</span></figcaption></figure>';

export const outsetGallery =
  '<figure class="tiptap-gallery tiptap-align-outset"><div class="tiptap-gallery-images">' +
  galleryPhoto('Fishing boats moored at a pier', LANDSCAPE) +
  galleryPhoto('Nets drying on the quay', SQUARE) +
  '</div><figcaption><span class="tiptap-figure-caption">The harbour at dawn</span></figcaption></figure>';

export const wideGallery =
  '<figure class="tiptap-gallery tiptap-align-wide"><div class="tiptap-gallery-images">' +
  galleryPhoto('Fishing boats moored at a pier', LANDSCAPE) +
  galleryPhoto('A lighthouse above the harbour', PORTRAIT) +
  '</div><figcaption><span class="tiptap-figure-caption">The harbour at dawn</span></figcaption></figure>';

export const fullGallery =
  '<figure class="tiptap-gallery tiptap-align-full"><div class="tiptap-gallery-images">' +
  galleryPhoto('Fishing boats moored at a pier', LANDSCAPE, 'Jane Doe') +
  galleryPhoto('Nets drying on the quay', SQUARE) +
  '</div><figcaption><span class="tiptap-figure-credit">Jane Doe</span></figcaption></figure>';

// An article's picture, as a card links it: its shape the article's, and its
// alt empty, the card's title naming the link.
const articlePicture =
  '<picture><source type="image/jxl" srcset="https://static.example/uploads/store/article-300.jxl 300w" sizes="auto">' +
  '<img src="https://static.example/uploads/store/article-1200.jpg" alt="" width="1200" height="660" ' +
  'srcset="https://static.example/uploads/store/article-300.jpg 300w" sizes="auto" loading="lazy"></picture>';

const articleText =
  '<span class="tiptap-link-card-title">The harbour reopens after the storm</span>' +
  '<time datetime="2026-11-28T09:15:00.000Z">28 November 2026</time>';

// A card at its column's whole width, which writes none.
export const linkCard =
  '<a class="tiptap-link-card tiptap-align-center tiptap-link-card-label-read-more" href="/articles/the-harbour-reopens">' +
  `${articlePicture}${articleText}</a>`;

// A card outset at the right, its label Related, which writes none.
export const outsetLinkCard =
  '<a class="tiptap-link-card tiptap-align-outset-right" href="/articles/the-harbour-reopens" style="--tiptap-width: 33%;">' +
  `${articlePicture}${articleText}</a>`;

// A card wide at the left, leaving its page's picture out.
export const wideLinkCard =
  '<a class="tiptap-link-card tiptap-align-wide-left tiptap-link-card-without-image" href="/articles/the-harbour-reopens" style="--tiptap-width: 33%;">' +
  `${articleText}</a>`;

// A card of a page with neither a picture nor a date.
export const leftLinkCard =
  '<a class="tiptap-link-card tiptap-align-left tiptap-link-card-label-also-read" href="/contact" style="--tiptap-width: 50%;">' +
  '<span class="tiptap-link-card-title">Contact Us</span></a>';

// A file's card, its parts as the card writes them.
const fileCardOf = (
  kind: string | null,
  layout: string,
  width: number | null,
  [file, name, details]: [string, string, string]
) =>
  `<a class="tiptap-file-card${kind ? ` tiptap-file-card-${kind}` : ''} tiptap-align-${layout}" ` +
  `href="https://static.example/uploads/store/${file}" target="_blank"` +
  `${width ? ` style="--tiptap-width: ${width}%;"` : ''} rel="noopener">` +
  `<span class="tiptap-file-card-name">${name}</span>` +
  `<span class="tiptap-file-card-details">${details}</span>` +
  '<span class="tiptap-file-card-new-tab">(opens in a new tab)</span></a>';

// A card as it goes in, centred at half its column.
export const fileCard = fileCardOf('pdf', 'center', 50, [
  'report.pdf',
  'Annual report 2025',
  'PDF · 1.2 MB'
]);

export const wordFileCard = fileCardOf('word', 'left', 33, [
  'minutes.docx',
  'Minutes of the harbour board',
  'DOCX · 48 KB'
]);

export const excelFileCard = fileCardOf('excel', 'outset-right', 25, [
  'tonnage.xlsx',
  'Tonnage by month',
  'XLSX · 312 KB'
]);

export const powerpointFileCard = fileCardOf('powerpoint', 'wide-left', 33, [
  'plans.pptx',
  'Plans for the new quay',
  'PPTX · 5.6 MB'
]);

// A card of a file no program's icon draws, at its column's whole width,
// which writes none.
export const plainFileCard = fileCardOf(null, 'center', null, [
  'arrivals.csv',
  'Arrivals this week',
  'CSV · 2 KB'
]);

// A table no line has moved, its columns at even shares.
export const table =
  '<div class="table-responsive" role="region" tabindex="0" aria-label="Table">' +
  '<table class="tiptap-table"><colgroup><col style="--tiptap-column-width: 50%;"><col style="--tiptap-column-width: 50%;"></colgroup><tbody>' +
  '<tr><th><p>Port</p></th><th><p>Ships</p></th></tr>' +
  '<tr><td><p>Chattogram</p></td><td><p>12</p></td></tr>' +
  '</tbody></table></div>';

export const captionedTable =
  '<div class="table-responsive" role="region" tabindex="0" aria-label="Ships by port">' +
  '<table class="tiptap-table"><caption>Ships by port</caption>' +
  '<colgroup><col style="--tiptap-column-width: 50%;"><col style="--tiptap-column-width: 50%;"></colgroup><tbody>' +
  '<tr><th><p>Port</p></th><th><p>Ships</p></th></tr>' +
  '<tr><td><p>Chattogram</p></td><td><p>12</p></td></tr>' +
  '</tbody></table></div>';

// A table whose lines have moved, a row given a height and a cell a colour.
export const styledTable =
  '<div class="table-responsive" role="region" tabindex="0" aria-label="Table">' +
  '<table class="tiptap-table"><colgroup><col style="--tiptap-column-width: 30.5%;"><col style="--tiptap-column-width: 69.5%;"></colgroup><tbody>' +
  '<tr><th><p>Port</p></th><th><p>Ships</p></th></tr>' +
  '<tr style="--tiptap-row-height: 2.5em;"><td style="background-color: var(--tiptap-highlight-yellow);"><p>Chattogram</p></td><td><p>12</p></td></tr>' +
  '</tbody></table></div>';

// A YouTube video's card as it goes in, at its column's whole width, which
// writes none, the video starting a minute and a half in.
export const video =
  '<a class="tiptap-media-card tiptap-media-card-youtube tiptap-align-center" ' +
  'href="https://www.youtube.com/watch?v=M7lc1UVf-VE&amp;t=90">A talk</a>';

export const leftVideo =
  '<a class="tiptap-media-card tiptap-media-card-youtube tiptap-align-left" ' +
  'href="https://www.youtube.com/watch?v=M7lc1UVf-VE" style="--tiptap-width: 50%;">A talk</a>';

// A YouTube Short, kept as its own link, which stands upright.
export const youtubeShort =
  '<a class="tiptap-media-card tiptap-media-card-youtube tiptap-align-center" ' +
  'href="https://www.youtube.com/shorts/YugawDL8G4M">A Short</a>';

// A video or a post of each other site's, each kept as the one link its kind
// keeps of it.
export const facebookVideo =
  '<a class="tiptap-media-card tiptap-media-card-facebook-video tiptap-align-center" ' +
  'href="https://www.facebook.com/facebook/videos/10153231379946729/">A video</a>';

export const facebookPost =
  '<a class="tiptap-media-card tiptap-media-card-facebook-post tiptap-align-center" ' +
  'href="https://www.facebook.com/shinytoyguns/posts/207301635950596/">A post</a>';

export const instagramReel =
  '<a class="tiptap-media-card tiptap-media-card-instagram tiptap-align-center" ' +
  'href="https://www.instagram.com/reel/CNQceozHg0X/">A reel</a>';

export const instagramPost =
  '<a class="tiptap-media-card tiptap-media-card-instagram tiptap-align-center" ' +
  'href="https://www.instagram.com/p/rIHkdktRZU/">A photo</a>';

export const tiktokVideo =
  '<a class="tiptap-media-card tiptap-media-card-tiktok tiptap-align-center" ' +
  'href="https://www.tiktok.com/@scout2015/video/6718335390845095173">A clip</a>';

export const tiktokPhotoPost =
  '<a class="tiptap-media-card tiptap-media-card-tiktok tiptap-align-center" ' +
  'href="https://www.tiktok.com/@mudfightband/photo/7380768015870151969">Photos</a>';

export const xPost =
  '<a class="tiptap-media-card tiptap-media-card-x-post tiptap-align-center" ' +
  'href="https://x.com/jack/status/20">A first post</a>';

export const size =
  '<p><span style="font-size: var(--lg-font-size);">Large</span> text</p>';

export const color =
  '<p><span style="color: var(--tiptap-text-red);">Red</span> text</p>';

export const highlight =
  '<p><mark data-color="var(--tiptap-highlight-yellow)" ' +
  'style="background-color: var(--tiptap-highlight-yellow); color: inherit;">Marked</mark> text</p>';

export const spacing =
  '<p style="line-height: var(--tiptap-line-height-150); margin-top: var(--tiptap-block-spacing); ' +
  'margin-bottom: var(--tiptap-block-spacing);">Spaced</p>';

export const subscript = '<p>H<sub>2</sub>O</p>';

// A note's reference and the note it cites share an id, and the number of
// its place among the references.
const reference = (number: number, id: string) =>
  `<sup id="fnref:${number}"><a class="footnote-ref" data-id="${id}" href="#fn:${number}" ` +
  `data-reference-number="${number}">${number}</a></sup>`;

const HARBOUR_NOTE = '5b0e2c4a-7d1f-4e8b-9c3a-2f6d8e1b7a40';
const STORM_NOTE = 'c7a19e3d-2b5f-4a60-8d4e-9f0b3c6a1e25';

export const notes =
  `<p>The harbour reopened${reference(1, HARBOUR_NOTE)} after the storm${reference(2, STORM_NOTE)}.</p>` +
  '<ol class="footnotes">' +
  `<li id="fn:1" data-id="${HARBOUR_NOTE}"><p>On 28 November 2026.</p></li>` +
  `<li id="fn:2" data-id="${STORM_NOTE}"><p>As the port authority named it.</p></li>` +
  '</ol>';

// A divider as it stands unless aligned, centred; at the start; and across
// the column, as Justify sets it.
export const divider =
  '<hr><hr style="text-align: start;"><hr style="text-align: justify;">';

// Blocks written right to left, each standing in the body carrying `dir` and
// what it holds none; a Bangla paragraph, read left to right as the page is,
// none at all.
export const direction =
  '<h2 dir="auto">الموانئ</h2>' +
  '<p dir="auto">مرحبا بالعالم، هذه فقرة عربية.</p>' +
  '<p>আমার সোনার বাংলা, আমি তোমায় ভালোবাসি।</p>' +
  '<ul dir="auto"><li><p>الأول</p></li><li><p>الثاني</p></li></ul>' +
  '<blockquote dir="auto"><p>اقتباس</p></blockquote>' +
  '<div class="table-responsive" role="region" tabindex="0" aria-label="Table" dir="auto">' +
  '<table class="tiptap-table"><colgroup><col style="--tiptap-column-width: 50%;"><col style="--tiptap-column-width: 50%;"></colgroup><tbody>' +
  '<tr><th><p>الميناء</p></th><th><p>السفن</p></th></tr>' +
  '<tr><td><p>شيتاغونغ</p></td><td><p>12</p></td></tr>' +
  '</tbody></table></div>' +
  `<figure class="tiptap-figure tiptap-align-center" dir="auto">${photo('Fishing boats moored at a pier')}` +
  '<figcaption><span class="tiptap-figure-caption">الميناء عند الفجر</span> ' +
  '<span class="tiptap-figure-credit">Jane Doe</span></figcaption></figure>';
