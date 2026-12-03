"use client"

import { useState, useEffect } from "react"
import { useAuth } from "@/contexts/AuthContext"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import Link from "next/link"
import { Header } from "@/components/header"
import { ProfileSidebar } from "@/components/profile-sidebar"
import { DeleteAccountSection } from "@/components/delete-account-section"
import { supabase } from "@/lib/supabase"
import { isApp } from "@/lib/app-mode"
import { MANAGE_SUBSCRIPTIONS_URL } from "@/lib/app-purchases"
import { Crown, Loader2 } from "lucide-react"

const STRIPE_BILLING_PORTAL_URL = "https://billing.stripe.com/p/login/28EdR9gGxab32dj87xenS00"

export default function AccountPage() {
  const { user } = useAuth()
  const [isPremium, setIsPremium] = useState(false)
  // Who bills the membership (premium.premium_sources): 'apple' is the App Store,
  // 'stripe' and 'legacy' are the website. Empty before the migration has run.
  const [sources, setSources] = useState<string[]>([])
  const [createdAt, setCreatedAt] = useState<Date | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [inApp, setInApp] = useState(false)
  const [deleted, setDeleted] = useState(false)

  useEffect(() => {
    setInApp(isApp())
  }, [])

  useEffect(() => {
    const fetchPremiumStatus = async () => {
      if (!user) {
        setIsLoading(false)
        return
      }

      try {
        // "*" so the page works before and after premium_sources exists.
        const { data, error } = await supabase
          .from('premium')
          .select('*')
          .eq('uid', user.id)
          .single()

        if (error) {
          console.log('No premium record found:', error.message)
          setIsPremium(false)
        } else {
          setIsPremium(data?.premium === 'true')
          setSources(Array.isArray(data?.premium_sources) ? data.premium_sources : [])
          if (data?.created_at) {
            setCreatedAt(new Date(data.created_at))
          }
        }
      } catch (err) {
        console.error('Error checking premium status:', err)
        setIsPremium(false)
      } finally {
        setIsLoading(false)
      }
    }

    fetchPremiumStatus()
  }, [user])

  // Check if account was created more than 48 hours ago
  const canCancelSubscription = () => {
    if (!createdAt) return false
    const now = new Date()
    const hoursSinceCreation = (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60)
    return hoursSinceCreation > 48
  }

  const appleMember = isPremium && sources.includes('apple')
  // A member with no recorded source paid on the website (before the migration every member did).
  const webMember = isPremium && (sources.length === 0 || sources.includes('stripe') || sources.includes('legacy'))

  if (deleted) {
    return (
      <div>
        <Header />
        <div className="max-w-xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <Card>
            <CardContent className="pt-6 space-y-3">
              <h1 className="text-xl font-bold">Ditt konto är raderat</h1>
              <p className="text-gray-600">
                Ditt konto och dina sparade CV:n är borttagna. Tack för att du har använt CVfixaren.
              </p>
              <Link href="/" className="inline-block font-medium text-brand-700 underline underline-offset-2">
                Till startsidan
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div>
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:justify-between sm:items-center mb-8">
            <h1 className="text-2xl font-bold">Profil</h1>
            <Link href="/profil/skapa-cv">
              <Button>
                Logga in för att se ditt konto
              </Button>
            </Link>
          </div>
          <Card>
            <CardContent className="pt-6">
              <p className="text-center text-gray-500">Logga in för att se din kontoinformation.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div>
      <Header />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col gap-6 md:flex-row md:gap-8">
          {/* The app's tab bar has the same two places. */}
          <div className="app:hidden">
            <ProfileSidebar />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex justify-between items-center mb-8">
              <h1 className="text-2xl font-bold">Mitt Konto</h1>
            </div>

            {/* Account Info Card */}
            <Card className="mb-6">
              <CardContent className="pt-6">
                <div className="space-y-4">
                  <div>
                    <label className="font-medium">E-post</label>
                    <p className="text-gray-600 break-all">{user.email}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Subscription Card */}
            <Card className="mb-6">
              <CardContent className="pt-6">
                {isLoading ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <label className="font-medium">Medlemskap</label>
                      <div className="flex items-center gap-2 mt-1">
                        {isPremium ? (
                          <>
                            <Crown className="h-5 w-5 text-yellow-500" />
                            <span className="text-green-600 font-medium">Premium</span>
                          </>
                        ) : (
                          <span className="text-gray-600">Gratis</span>
                        )}
                      </div>
                    </div>

                    <div className="pt-4 border-t space-y-3">
                      {appleMember && (
                        inApp ? (
                          <a href={MANAGE_SUBSCRIPTIONS_URL}>
                            <Button variant="outline">Hantera prenumeration i App Store</Button>
                          </a>
                        ) : (
                          <p className="text-sm text-gray-500">
                            Ditt medlemskap betalas via App Store. Du hanterar eller avslutar det under Prenumerationer i
                            inställningarna på din iPhone.
                          </p>
                        )
                      )}

                      {webMember && (
                        inApp ? (
                          // No link out to the website's payments from inside the app (App Store rules).
                          <p className="text-sm text-gray-500">
                            Ditt medlemskap betalas via cvfixaren.se. Du hanterar eller avslutar det när du är inloggad
                            på webbplatsen.
                          </p>
                        ) : canCancelSubscription() ? (
                          <a
                            href={STRIPE_BILLING_PORTAL_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Button variant="outline" className="text-red-600 border-red-200 hover:bg-red-50 hover:border-red-300">
                              Avsluta medlemskap
                            </Button>
                          </a>
                        ) : (
                          <div className="text-sm text-gray-500">
                            Du kan avsluta ditt medlemskap 48 timmar efter registrering.
                          </div>
                        )
                      )}

                      {!isPremium && (
                        inApp ? (
                          <p className="text-sm text-gray-500">
                            Med Premium laddar du ned ditt CV som PDF. Du kan skaffa Premium när du laddar ned ditt CV.
                          </p>
                        ) : (
                          <Link href="/profil/skapa-cv">
                            <Button>
                              <Crown className="h-4 w-4 mr-2" />
                              Uppgradera till premium
                            </Button>
                          </Link>
                        )
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {!isLoading && (
              <DeleteAccountSection appleMember={appleMember} inApp={inApp} onDeleted={() => setDeleted(true)} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
