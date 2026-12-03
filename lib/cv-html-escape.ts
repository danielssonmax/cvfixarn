/**
 * Escaping for the CV HTML generators (lib/generate-cv-html*.ts).
 *
 * The generators build HTML from template strings, and the result is rendered
 * with dangerouslySetInnerHTML in the preview, the CV thumbnails and the print
 * page Puppeteer turns into the PDF. Until December 2026 user text went in
 * unescaped, so markup in any field (typed, or read out of an imported PDF)
 * became live HTML in the user's own session.
 *
 * Each generator now escapes its input once, at the top (escapeCvData,
 * escapeSections). Rich text, which is always a `description` field, is left
 * alone there and goes through the generator's stripHTML, which removes the
 * tags and escapes what is left.
 */

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}

/** Text made safe for HTML content and for a double- or single-quoted attribute. */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return ""
  return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char])
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }

/** Turns the entities a rich-text editor writes (&amp;, &nbsp;, &#39;, …) back into characters. */
export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const code = entity[1] === "x" || entity[1] === "X" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
    }
    return NAMED[entity.toLowerCase()] ?? match
  })
}

/** Keys whose value is rich text (HTML): the generators strip and escape those themselves. */
const RICH_TEXT_KEYS = new Set(["description"])

/**
 * A copy of the CV data with every string escaped, except rich-text fields.
 * Numbers, booleans and the shape of the data are kept as they are.
 */
export function escapeCvData<T>(data: T): T {
  const walk = (value: unknown, key: string | null, depth: number): unknown => {
    if (depth > 12) return value
    if (typeof value === "string") return key !== null && RICH_TEXT_KEYS.has(key) ? value : escapeHtml(value)
    if (Array.isArray(value)) return value.map((item) => walk(item, null, depth + 1))
    if (value && typeof value === "object") {
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = walk(v, k, depth + 1)
      return out
    }
    return value
  }
  return walk(data, null, 0) as T
}

/** The section list with its titles escaped (users can rename sections). */
export function escapeSections<T>(sections: T): T {
  if (!Array.isArray(sections)) return sections
  return sections.map((section) =>
    section && typeof section === "object" && typeof (section as any).title === "string"
      ? { ...section, title: escapeHtml((section as any).title) }
      : section,
  ) as unknown as T
}
