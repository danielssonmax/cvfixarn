import "server-only"
import { createClient } from "@supabase/supabase-js"

/**
 * The signed-in user behind an API request, verified with Supabase, or null.
 *
 * The browser keeps its session in two places (lib/supabase in localStorage,
 * and the auth-helpers cookies), so both are tried: first the
 * `Authorization: Bearer <access token>` header, then the `sb-*-auth-token`
 * cookie. A user id in the request body or query string is never trusted.
 */
export async function getRequestUserId(request: Request): Promise<string | null> {
  const authClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
  })

  const verify = async (token: string | null | undefined): Promise<string | null> => {
    if (!token) return null
    const { data, error } = await authClient.auth.getUser(token)
    return !error && data.user ? data.user.id : null
  }

  const auth = request.headers.get("authorization") || ""
  const fromHeader = await verify(auth.startsWith("Bearer ") ? auth.slice(7) : null)
  if (fromHeader) return fromHeader

  return verify(accessTokenFromCookies(request.headers.get("cookie") || ""))
}

/**
 * The access token in the auth-helpers cookie. Long sessions are split over
 * `sb-<ref>-auth-token.0`, `.1`, …, which are joined before parsing.
 */
function accessTokenFromCookies(cookieHeader: string): string | null {
  const cookies = new Map<string, string>()
  for (const part of cookieHeader.split(";")) {
    const index = part.indexOf("=")
    if (index > 0) cookies.set(part.slice(0, index).trim(), part.slice(index + 1).trim())
  }
  const name = Array.from(cookies.keys()).find((key) => /^sb-[^.]+-auth-token(\.0)?$/.test(key))
  if (!name) return null
  const base = name.replace(/\.0$/, "")
  let raw = cookies.get(base) ?? ""
  if (!raw) {
    for (let i = 0; cookies.has(`${base}.${i}`); i++) raw += cookies.get(`${base}.${i}`)
  }
  try {
    let value = decodeURIComponent(raw)
    if (value.startsWith("base64-")) value = Buffer.from(value.slice(7), "base64").toString("utf8")
    const parsed = JSON.parse(value)
    const token = Array.isArray(parsed) ? parsed[0] : parsed?.access_token
    return typeof token === "string" ? token : null
  } catch {
    return null
  }
}
