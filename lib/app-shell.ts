import { isApp } from "@/lib/app-mode"

/**
 * What the site asks of the iOS app around it (the Capacitor shell). Every
 * function also works on the web, where it does what a browser would. The
 * native plugins are imported only when a call is made in the app, so their
 * code is never downloaded by a web visitor.
 *
 * Never return or await a Capacitor plugin object from an async function: the
 * plugin proxy answers every property, `then` included, so the promise never
 * settles. Return the module and read the plugin from it.
 */

/** Hosts that are this site: links to them stay in the app's own web view. */
const OWN_HOSTS = new Set(["cvfixaren.se", "www.cvfixaren.se"])

export function isOwnHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (OWN_HOSTS.has(host)) return true
  // The page's own host too, so a local or preview build treats itself as the site.
  return typeof window !== "undefined" && host === window.location.hostname.toLowerCase()
}

/**
 * Opens a page that is not part of the site: a job ad, a partner, Apple's
 * licence agreement. On the web the browser goes there. In the app it opens in
 * the in-app browser, a sheet over the app that the user closes to come back;
 * without it the link would leave the app for Safari.
 */
export async function openExternal(url: string): Promise<void> {
  if (isApp()) {
    try {
      const { Browser } = await import("@capacitor/browser")
      await Browser.open({ url })
      return
    } catch (error) {
      // The plugin is missing or failed: leaving for Safari still shows the page.
      console.error("In-app browser failed:", error)
    }
  }
  window.location.href = url
}

/** Reads a Blob as base64 without the "data:...;base64," prefix. */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the file"))
    reader.onload = () => {
      const result = String(reader.result || "")
      const comma = result.indexOf(",")
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.readAsDataURL(blob)
  })
}

/** A file name the phone's file system accepts: no slashes or control characters, ends in .pdf. */
export function safePdfName(name: string): string {
  const base = (name || "cv")
    .replace(/\.pdf$/i, "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
  return `${base || "cv"}.pdf`
}

/**
 * Saves a file the user asked for, such as their CV as a PDF.
 *
 * On the web: the usual download through a link on a blob URL.
 *
 * In the app a web view ignores that link (and jsPDF's save()), so the file is
 * written to the app's cache folder and the iOS share sheet opens on it. From
 * there the user saves it to Files, mails it or opens it in another app.
 *
 * Resolves to "shared", "downloaded" or "cancelled" (the user closed the share
 * sheet without choosing). Throws when the file could not be written.
 */
export async function saveFile(blob: Blob, fileName: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const name = safePdfName(fileName)
  if (!isApp()) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = name
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    // Some browsers read the URL after the click returns.
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return "downloaded"
  }

  const data = await blobToBase64(blob)
  const filesystem = await import("@capacitor/filesystem")
  const written = await filesystem.Filesystem.writeFile({
    path: name,
    data,
    directory: filesystem.Directory.Cache,
    recursive: true,
  })
  const share = await import("@capacitor/share")
  try {
    await share.Share.share({ title: name, files: [written.uri] })
    return "shared"
  } catch (error) {
    // Closing the share sheet rejects with "Share canceled"; that is not a failure.
    const message = String((error as { message?: string } | null)?.message || error)
    if (/cancel/i.test(message)) return "cancelled"
    throw error
  }
}
