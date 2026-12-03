import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getRequestUserId } from '@/lib/request-user'

export const runtime = 'nodejs'

// GET - Load one of the signed-in user's CVs by ID.
//
// The account comes from the caller's access token or session cookie, never
// from the query string: this route used to hand any CV to anyone who had its
// id. A user_id parameter is still accepted from older pages, but only when it
// is the caller's own.
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const cvId = searchParams.get('id')
    const requestedUserId = searchParams.get('user_id')

    if (!cvId) {
      return NextResponse.json({ success: false, error: 'CV ID is required' }, { status: 400 })
    }

    const userId = await getRequestUserId(request)
    if (!userId) {
      return NextResponse.json({ success: false, error: 'Not signed in' }, { status: 401 })
    }
    if (requestedUserId && requestedUserId !== userId) {
      return NextResponse.json({ success: false, error: 'CV not found' }, { status: 404 })
    }

    // Use service role key for database operations
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    )

    const { data, error } = await supabase
      .from('cvs')
      .select('id, user_id, data, title, created_at, updated_at')
      .eq('id', cvId)
      .eq('user_id', userId)
      .maybeSingle()

    if (error) {
      console.error('❌ Error loading CV:', error)
      throw error
    }

    if (!data) {
      return NextResponse.json({ success: false, error: 'CV not found' }, { status: 404 })
    }

    return NextResponse.json({ success: true, cv: data })
  } catch (error: any) {
    console.error('Error loading CV:', error)
    return NextResponse.json({ success: false, error: 'Could not load the CV' }, { status: 500 })
  }
}
