import { supabase } from "@/lib/supabase"

/**
 * The signed-in user's access token, for `Authorization: Bearer` on API calls.
 *
 * Login keeps the session in lib/supabase (localStorage), the same client
 * AuthContext uses. The editor also has an auth-helpers client that keeps a
 * session in cookies, which is often empty; pass it as `fallback` and it is
 * asked only when the first has nothing. Resolves to null when signed out.
 */
export async function getAccessToken(fallback?: {
  auth: { getSession: () => Promise<{ data: { session: { access_token?: string } | null } }> }
}): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession()
    if (data.session?.access_token) return data.session.access_token
  } catch {
    // Fall through to the other client.
  }
  if (!fallback) return null
  try {
    const { data } = await fallback.auth.getSession()
    return data.session?.access_token ?? null
  } catch {
    return null
  }
}

/** The Authorization header for an API call, or none when signed out. */
export async function authHeaders(fallback?: Parameters<typeof getAccessToken>[0]): Promise<Record<string, string>> {
  const token = await getAccessToken(fallback)
  return token ? { Authorization: `Bearer ${token}` } : {}
}
