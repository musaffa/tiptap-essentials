/** The office suite a paste was copied from. */
export type OfficeSource = 'word' | 'wordOnline' | 'googleDocs';

/**
 * Which office suite wrote a paste's HTML, read from the marks each leaves in
 * it, or none. Excel and PowerPoint name Office's namespace as Word does, so
 * Word is told by its own: its namespace or its program's id.
 */
export function officeSource(html: string): OfficeSource | null {
  if (html.includes('id="docs-internal-guid-')) {
    return 'googleDocs';
  }
  if (
    html.includes('urn:schemas-microsoft-com:office:word') ||
    /<meta[^>]+content=["']?Word\.Document/i.test(html)
  ) {
    return 'word';
  }
  if (/class="[^"]*\b(?:OutlineElement|NormalTextRun)\b/.test(html)) {
    return 'wordOnline';
  }
  return null;
}
