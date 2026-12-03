"use client"
import { useState, useEffect, useRef, useCallback } from "react"
import { useForm } from "react-hook-form"
import ResumeEditor from "@/components/resume-editor"
import type { ResumeEditorHandle } from "@/components/resume-editor"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { loadStripe } from "@stripe/stripe-js"
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js"
import { toast } from "@/components/ui/use-toast"
import Link from "next/link"
import { Check } from "lucide-react"
import { createCheckoutSession, checkSubscriptionStatus } from "@/app/actions/stripe"
import { useAuth } from "@/contexts/AuthContext"
import CapturePayment from "@/components/capture-payment"
import { confirmCheckout, fetchIsSubscribed } from "@/lib/subscription-client"
import { SignupPopup } from "@/components/signup-popup"
import html2canvas from "html2canvas"
import jsPDF from "jspdf"
import { supabase } from "@/lib/supabase"
import { useSearchParams } from "next/navigation"
import type { JobMatchResult } from "@/lib/jobs/types"

const stripePromise = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY 
  ? loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)
  : null

const isPasswordValid = (password: string): boolean => {
  const minLength = 8
  const hasUpperCase = /[A-Z]/.test(password)
  const hasLowerCase = /[a-z]/.test(password)
  const hasNumbers = /\d/.test(password)
  const hasNonalphas = /\W/.test(password)
  return password.length >= minLength && hasUpperCase && hasLowerCase && hasNumbers && hasNonalphas
}

type FormValues = {
  personalInfo: {
    firstName: string
    lastName: string
    email: string
    summary: string
  }
  workExperience: any[]
  education: any[]
  skills: any[]
  languages: any[]
  certifications: any[]
  projects: any[]
  references: any[]
  password: string
  sections: {
    profile: { description?: string }
    courses: any[]
    internship: any[]
    references: any[]
    traits: any[]
    certificates: any[]
    achievements: any[]
    hobbies: { description?: string }
  }
}

export default function CVMallClient() {
  const searchParams = useSearchParams()
  const { user, signIn, signUp } = useAuth()
  const [selectedTemplate, setSelectedTemplate] = useState(() => searchParams.get('template') || "default")
  const [isDownloading, setIsDownloading] = useState(false)
  const [showPaymentDialog, setShowPaymentDialog] = useState(false)
  const [clientSecret, setClientSecret] = useState<string | null>(null)
  const [showCapturePayment, setShowCapturePayment] = useState(false)
  const [isLoadingPayment, setIsLoadingPayment] = useState(false)
  const [isSubscribed, setIsSubscribed] = useState(false)
  const [showSignupPopup, setShowSignupPopup] = useState(false)
  const [popupMode, setPopupMode] = useState<"signup" | "login">("signup")
  const [isLoginOpen, setIsLoginOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isDataLoaded, setIsDataLoaded] = useState(false)
  const [lastLoadedId, setLastLoadedId] = useState<string | null>(null)
  const [isInitialLoad, setIsInitialLoad] = useState(true)
  const [isLoadingCV, setIsLoadingCV] = useState(false)
  const [showSuccessDialog, setShowSuccessDialog] = useState(false)
  const hasLoadedData = useRef(false)
  const editorRef = useRef<ResumeEditorHandle>(null)
  const editId = searchParams.get('edit')
  const shouldOpenPayment = searchParams.get('pay') === 'true'

  // The editor has already looked up open jobs for the CV; the paywall shows
  // that answer if there is one by now, and never fetches or waits for it.
  const [paywallJobMatch, setPaywallJobMatch] = useState<JobMatchResult | null>(null)
  const openCapturePayment = useCallback(() => {
    setPaywallJobMatch(editorRef.current?.getJobMatch() ?? null)
    setShowCapturePayment(true)
  }, [])

  // Read the Stripe return params once, on first render: the editor can rewrite
  // the URL before the signed-in user has loaded.
  const [checkoutReturn] = useState(() =>
    searchParams.get('checkout') === 'success'
      ? { sessionId: searchParams.get('session_id') }
      : null
  )
  const checkoutHandled = useRef(false)

  // Returned from Stripe checkout: verify the session server-side (which also marks the
  // account paid), then report the Google Ads purchase conversion. Verifying first means
  // a visit to ?checkout=success without a completed payment never counts as a purchase.
  useEffect(() => {
    if (!checkoutReturn || !user || checkoutHandled.current) return
    checkoutHandled.current = true

    // Clean up URL by removing query params, so a reload cannot report it again
    const url = new URL(window.location.href)
    url.searchParams.delete('checkout')
    url.searchParams.delete('session_id')
    window.history.replaceState({}, '', url.pathname + (url.searchParams.toString() ? '?' + url.searchParams.toString() : ''))

    if (!checkoutReturn.sessionId) return

    confirmCheckout(checkoutReturn.sessionId).then((transactionId) => {
      if (!transactionId) return

      if (typeof window !== 'undefined' && (window as any).gtag) {
        (window as any).gtag('event', 'conversion', {
          'send_to': 'AW-16880470708/a_QzCJbbyOEbELSVnvE-',
          'value': 237.0,
          'currency': 'SEK',
          // One id per checkout: Google drops repeats of the same id, so a reload
          // never double counts but a later re-subscription still does count.
          'transaction_id': transactionId
        })
      }

      setIsSubscribed(true)
      setShowSuccessDialog(true)
    })
  }, [checkoutReturn, user])

  // When user lands on /skapa-cv with ?pay=true (after signup, or from the abandoned-CV email), open Stripe checkout immediately (no "konto skapat" popup).
  // ?new=true only means "start a new CV" (e.g. the "Skapa CV" button) and must not open checkout.
  // Ask the server rather than read isSubscribed: that is still false while the premium lookup
  // is in flight, which opened checkout for users who had already paid.
  const paymentPromptHandled = useRef(false)
  useEffect(() => {
    if (!shouldOpenPayment || !user || paymentPromptHandled.current) return
    paymentPromptHandled.current = true
    const url = new URL(window.location.href)
    url.searchParams.delete('pay')
    window.history.replaceState({}, '', url.pathname + (url.searchParams.toString() ? '?' + url.searchParams.toString() : ''))
    fetchIsSubscribed().then((subscribed) => {
      if (subscribed) {
        setIsSubscribed(true)
      } else {
        openCapturePayment()
      }
    })
  }, [shouldOpenPayment, user])

  // Use react-hook-form
  const form = useForm({
    defaultValues: {
      personalInfo: {
        firstName: "",
        lastName: "",
        email: "",
        summary: "",
      },
      workExperience: [],
      education: [],
      skills: [],
      languages: [],
      certifications: [],
      projects: [],
      references: [],
      password: "",
      sections: {
        profile: { description: "" },
        courses: [],
        internship: [],
        references: [],
        traits: [],
        certificates: [],
        achievements: [],
        hobbies: { description: "" }
      }
    },
  })

  const { control, handleSubmit, watch, reset, getValues } = form

  // Watch all form fields - DISABLED to prevent infinite loops
  // const formData = watch([
  //   'personalInfo.firstName',
  //   'personalInfo.lastName',
  //   'personalInfo.email',
  //   'personalInfo.summary',
  //   'workExperience',
  //   'education',
  //   'skills',
  //   'languages',
  //   'certifications',
  //   'projects',
  //   'references'
  // ])

  // Load CV data only when editId or user changes
  useEffect(() => {
    // Prevent re-running if already loading or loaded
    if (!editId || !user || hasLoadedData.current || isLoadingCV) {
      return
    }

    const loadData = async () => {
      console.log("Starting to load CV data for ID:", editId)
      setIsLoadingCV(true)
      setIsLoading(true)
      try {
        const { data, error } = await supabase
          .from('cvs')
          .select('*')
          .eq('id', editId)
          .eq('user_id', user.id)
          .single()

        if (error) {
          console.error("Error loading CV data:", error)
          throw error
        }

        if (data?.data) {
          console.log("Successfully loaded CV data:", data)
          console.log("Loaded CV data.data:", data.data)
          
          // Debug: Log sections data
          console.log("Sections data from database:", data.data.sections)
          
          // Ensure we have all required fields in the loaded data
          const loadedData = {
            personalInfo: {
              ...data.data.personalInfo,
              title: data.data.personalInfo?.title || "",
              firstName: data.data.personalInfo?.firstName || "",
              lastName: data.data.personalInfo?.lastName || "",
              email: data.data.personalInfo?.email || "",
              phone: data.data.personalInfo?.phone || "",
              location: data.data.personalInfo?.location || "",
              summary: data.data.personalInfo?.summary || "",
              photo: data.data.personalInfo?.photo || "",
              address: data.data.personalInfo?.address || "",
              postalCode: data.data.personalInfo?.postalCode || "",
              optionalFields: data.data.personalInfo?.optionalFields || {}
            },
            workExperience: data.data.workExperience || data.data.experience || [],
            education: data.data.education || [],
            skills: data.data.skills || [],
            languages: data.data.languages || [],
            sections: {
              profile: data.data.sections?.profile || [],
              courses: data.data.sections?.courses || [],
              internship: data.data.sections?.internship || [],
              references: data.data.sections?.references || [],
              traits: data.data.sections?.traits || [],
              certificates: data.data.sections?.certificates || [],
              achievements: data.data.sections?.achievements || [],
              hobbies: data.data.sections?.hobbies || {}
            }
          }

          // Debug: Log loaded sections
          console.log("Loaded sections after initialization:", loadedData.sections)

          // Check which sections have data and add them to the form
          const sectionsWithData = Object.entries(loadedData.sections).filter(([key, value]) => {
            console.log(`Checking section ${key}:`, value)
            if (Array.isArray(value)) {
              const hasData = value.length > 0
              console.log(`Section ${key} is array, has data:`, hasData)
              return hasData
            } else if (typeof value === 'object') {
              const hasData = Object.keys(value).length > 0
              console.log(`Section ${key} is object, has data:`, hasData)
              return hasData
            }
            return false
          }).map(([key]) => key)

          console.log("Sections with data:", sectionsWithData)

          // Add sections with data to the form
          if (sectionsWithData.length > 0) {
            const currentValues = getValues()
            console.log("Current form values:", currentValues)
            
            const updatedSections = {
              ...currentValues.sections,
              ...sectionsWithData.reduce((acc, section) => ({
                ...acc,
                [section]: (loadedData.sections as any)[section]
              }), {} as any)
            }
            
            console.log("Updated sections:", updatedSections)
            loadedData.sections = updatedSections
          }

          // Ensure workExperience is properly loaded
          if (loadedData.workExperience && loadedData.workExperience.length > 0) {
            console.log("Loading work experience data:", loadedData.workExperience)
          }

          console.log("Final loaded data before reset:", loadedData)
          reset(loadedData)
          hasLoadedData.current = true
          setLastLoadedId(editId)
          setIsInitialLoad(false)
        }
      } catch (error) {
        console.error("Error in loadCVData:", error)
        toast({
          title: "Error",
          description: "Failed to load CV data. Please try again.",
          variant: "destructive",
        })
      } finally {
        setIsLoadingCV(false)
        setIsLoading(false)
      }
    }

    loadData()
  }, [editId, user])

  // Reset states when user changes
  useEffect(() => {
    if (user) {
      hasLoadedData.current = false
      setLastLoadedId(null)
      setIsInitialLoad(true)
    }
  }, [user])

  // Check if user has premium status
  useEffect(() => {
    const checkPremiumStatus = async () => {
      if (!user) {
        setIsSubscribed(false)
        return
      }
      
      try {
        const { data, error } = await supabase
          .from('premium')
          .select('premium')
          .eq('uid', user.id)
          .single()
        
        if (error) {
          console.log('No premium record found:', error.message)
          setIsSubscribed(false)
          return
        }
        
        if (data?.premium === 'true') {
          console.log('User has premium status')
          setIsSubscribed(true)
        } else {
          console.log('User premium status:', data?.premium)
          setIsSubscribed(false)
        }
      } catch (err) {
        console.error('Error checking premium status:', err)
        setIsSubscribed(false)
      }
    }
    
    checkPremiumStatus()
  }, [user])

  const handleSignupSuccess = () => {
    openCapturePayment()
  }

  const handleDownloadClick = () => {
    if (user) {
      if (isSubscribed) {
        downloadPDF()
      } else {
        openCapturePayment()
      }
    } else {
      setShowSignupPopup(true)
    }
  }

  const saveCV = async () => {
    const currentValues = getValues()
    console.log("Form data to save:", currentValues)
    
    if (user) {
      const cvData = {
        user_id: user.id,
        data: {
          personalInfo: currentValues.personalInfo || {},
          workExperience: currentValues.workExperience || [],
          education: currentValues.education || [],
          skills: currentValues.skills || [],
          languages: currentValues.languages || [],
          sections: currentValues.sections || {
            profile: [],
            courses: [],
            internship: [],
            references: [],
            traits: [],
            certificates: [],
            achievements: [],
            hobbies: {}
          }
        },
        title: currentValues.personalInfo?.firstName || currentValues.personalInfo?.lastName 
          ? `${currentValues.personalInfo.firstName || ''} ${currentValues.personalInfo.lastName || ''}'s CV`.trim()
          : 'Untitled CV'
      }
      console.log("Saving CV data:", cvData)

      const { data, error } = await supabase
        .from('cvs')
        .upsert([cvData], {
          onConflict: 'user_id,title'
        })
        .select()

      if (error) {
        console.error("Error storing CV data:", {
          message: error.message,
          code: error.code,
          details: error.details,
          hint: error.hint
        })
        toast({
          title: "Error",
          description: `Failed to save CV data: ${error.message}`,
          variant: "destructive",
        })
        throw error
      } else {
        console.log("CV data saved successfully:", data)
        toast({
          title: "Success",
          description: "CV saved successfully.",
        })
      }
    }
  }

  const downloadPDF = async () => {
    setIsDownloading(true)
    try {
      // Spara först CV:t innan nedladdning
      await saveCV()

      const resumePreview = document.getElementById("resume-preview")
      if (!resumePreview) {
        throw new Error("Resume preview element not found")
      }

      // Vänta på att alla element ska laddas
      await new Promise(resolve => setTimeout(resolve, 500))

      // Skapa en container för att fånga allt innehåll
      const container = document.createElement('div')
      container.style.position = 'absolute'
      container.style.left = '-9999px'
      container.style.top = '-9999px'
      document.body.appendChild(container)

      // Klona hela preview-elementet
      const clone = resumePreview.cloneNode(true) as HTMLElement
      container.appendChild(clone)

      // Sätt explicit stilar för att säkerställa korrekt rendering
      clone.style.width = '210mm'
      clone.style.height = 'auto'
      clone.style.overflow = 'visible'
      clone.style.backgroundColor = '#FFFFFF'

      const canvas = await html2canvas(clone, {
        scale: 2,
        useCORS: true,
        logging: false,
        allowTaint: true,
        backgroundColor: '#FFFFFF',
        windowWidth: 210 * 3.78, // Konvertera mm till pixlar
        windowHeight: clone.scrollHeight
      })

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      })

      const imgData = canvas.toDataURL("image/png")
      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width

      // Beräkna antalet sidor som behövs
      const pageHeight = pdf.internal.pageSize.getHeight()
      const totalPages = Math.ceil(pdfHeight / pageHeight)

      // Lägg till innehållet på varje sida
      for (let i = 0; i < totalPages; i++) {
        if (i > 0) {
          pdf.addPage()
        }
        
        const position = -i * pageHeight
        pdf.addImage(imgData, "PNG", 0, position, pdfWidth, pdfHeight)
      }

      // Spara PDF:en
      pdf.save("resume.pdf")

      // Städa upp
      document.body.removeChild(container)
    } catch (error) {
      console.error("Error generating PDF:", error)
      toast({
        title: "Error",
        description: "Failed to generate PDF. Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsDownloading(false)
    }
  }

  const handleCreateCheckoutSession = async () => {
    setIsLoadingPayment(true)
    try {
      const { clientSecret } = await createCheckoutSession("price_1234567890")
      setClientSecret(clientSecret || null)
      setShowPaymentDialog(true)
    } catch (error) {
      console.error("Error creating checkout session:", error)
      toast({
        title: "Error",
        description: "Failed to create checkout session. Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsLoadingPayment(false)
    }
  }

  return (
    // data-app-fullscreen: in the iOS app the editor fills the screen below the
    // status bar, with its own bottom bar instead of the tab bar (app/globals.css).
    <div data-app-fullscreen className="flex flex-col h-screen overflow-hidden app:h-[calc(100vh_-_var(--app-top))]">
      {/* Main content */}
      <main className="flex-1 overflow-hidden flex-col">
        <ResumeEditor 
          ref={editorRef}
          selectedTemplate={selectedTemplate}
          form={form}
        />
      </main>

      {/* Capture Payment Dialog */}
      <CapturePayment
        isOpen={showCapturePayment}
        jobMatch={paywallJobMatch}
        onClose={() => setShowCapturePayment(false)}
        onPaymentSuccess={() => {
          setShowCapturePayment(false)
          setIsSubscribed(true)
          editorRef.current?.download()
        }}
      />

      {/* Signup Popup */}
      <SignupPopup
        isOpen={showSignupPopup}
        onClose={() => setShowSignupPopup(false)}
        onSignupSuccess={() => {
          setShowSignupPopup(false)
          openCapturePayment()
        }}
        onOpenLogin={() => setPopupMode("login")}
      />

      {/* Payment Success Dialog */}
      <Dialog open={showSuccessDialog} onOpenChange={setShowSuccessDialog}>
        <DialogContent className="sm:max-w-md" aria-describedby="conversion-description">
          <DialogHeader>
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50">
              <Check className="h-6 w-6 text-brand-700" strokeWidth={2.5} />
            </span>
            <DialogTitle className="mt-3 text-2xl text-center">
              Grattis!
            </DialogTitle>
          </DialogHeader>
          <div id="conversion" className="pt-2 text-center">
            <p id="conversion-description" className="text-base text-ink-600 mb-6">
              Du är ett steg närmare ditt nya jobb! Ladda ner ditt nya CV nu
            </p>
            <Button
              onClick={() => {
                setShowSuccessDialog(false)
                // The editor's own download: it renders the CV that is open and
                // re-checks the subscription server-side.
                editorRef.current?.download()
              }}
              size="lg"
              className="w-full"
            >
              Ladda ner CV
            </Button>
            <Button
              variant="outline"
              onClick={() => setShowSuccessDialog(false)}
              className="w-full mt-3"
            >
              Stäng
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Stripe Checkout Dialog */}
      <Dialog open={showPaymentDialog} onOpenChange={setShowPaymentDialog}>
        <DialogContent className="sm:max-w-[480px] p-0 gap-0">
          <div className="p-6">
            <DialogHeader className="mb-6 p-0 pr-8">
              <DialogTitle className="text-xl">Betalning</DialogTitle>
            </DialogHeader>
            {isLoadingPayment ? (
              <div className="flex items-center justify-center p-4">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              </div>
            ) : clientSecret ? (
              <div className="overflow-y-auto max-h-[80vh]">
                <EmbeddedCheckoutProvider stripe={stripePromise} options={{ clientSecret }}>
                  <EmbeddedCheckout />
                </EmbeddedCheckoutProvider>
              </div>
            ) : (
              <div className="text-center p-4">
                <p>Failed to load payment form. Please try again.</p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

    </div>
  )
}
