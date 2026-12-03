"use client"

import { useState, useEffect } from "react"
import { useAuth } from "@/contexts/AuthContext"
import { supabase } from "@/lib/supabase"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { toast } from "@/components/ui/use-toast"
import { format } from "date-fns"
import { sv } from "date-fns/locale"
import { MoreVertical, Grid3x3, List, Plus } from "lucide-react"
import Link from "next/link"
import { Header } from "@/components/header"
import { SignupPopup } from "@/components/signup-popup"
import { CVThumbnail } from "@/components/cv-thumbnail"
import { JobMatchCard } from "@/components/job-match-card"
import { useJobMatch } from "@/hooks/use-job-match"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

interface CV {
  id: string
  title: string
  created_at: string
  updated_at: string
  cvData?: any
}

type ViewMode = "grid" | "list"

export default function ProfilePage() {
  const { user } = useAuth()
  const [cvs, setCvs] = useState<CV[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [cvToDelete, setCvToDelete] = useState<string | null>(null)
  const [isSignupOpen, setIsSignupOpen] = useState(false)
  const [popupMode, setPopupMode] = useState<"signup" | "login">("login")
  const [viewMode, setViewMode] = useState<ViewMode>("grid")
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null)

  // Open jobs for the CV worked on last (the list comes newest first). Null
  // until there is an answer, and on any failure.
  const latestCv = cvs[0]?.cvData
  const jobMatch = useJobMatch({
    title: latestCv?.personal_info?.title,
    location: latestCv?.personal_info?.location,
    experienceTitles: Array.isArray(latestCv?.work_experience)
      ? latestCv.work_experience.map((entry: any) => entry?.title)
      : [],
  })

  useEffect(() => {
    if (user) {
      fetchCVs()
    } else {
      setIsLoading(false)
    }
  }, [user])

  // Transform the JSONB data from the database into the flat format CVThumbnail expects
  // Handles both new format (flat with _settings) and old format (nested sections, workExperience)
  const transformCVDataForThumbnail = (dbRow: any): any => {
    if (!dbRow || !dbRow.data) return null
    
    const d = dbRow.data
    const settings = d._settings || {}
    const sections = d.sections || {}
    
    return {
      id: dbRow.id,
      selected_template: settings.selectedTemplate || 'default',
      selected_font: settings.selectedFont || 'Poppins',
      font_size: settings.fontSize === 'XS' ? 9 : settings.fontSize === 'S' ? 10 : settings.fontSize === 'M' ? 11 : settings.fontSize === 'L' ? 12 : settings.fontSize === 'XL' ? 13 : 11,
      line_height: settings.lineHeight ? parseFloat(settings.lineHeight) : 1.5,
      selected_color: settings.selectedColor || '#000000',
      header_color: settings.headerColor || '#000000',
      personal_info: d.personalInfo || {},
      work_experience: d.experience || d.workExperience || sections.experience?.items || [],
      education: d.education || sections.education?.items || [],
      skills: d.skills || sections.skills?.items || [],
      languages: d.languages || sections.languages?.items || [],
      profile: d.profile || sections.profile || null,
      courses: d.courses || sections.courses?.items || [],
      internships: d.internships || sections.internship?.items || [],
      certificates: d.certifications || sections.certificates?.items || [],
      achievements: d.achievements || sections.achievements?.items || [],
      references: d.references || sections.references?.items || [],
      traits: d.traits || sections.traits?.items || [],
      hobbies: d.hobbies || sections.hobbies?.items || [],
      section_order: settings.sectionOrder || ['personalInfo', 'profile', 'experience', 'education', 'skills', 'languages'],
      section_names: {},
    }
  }

  // Extract a display title from the CV JSONB data (handles both old and new formats)
  const extractCVTitle = (dbRow: any): string => {
    const personalInfo = dbRow?.data?.personalInfo
    if (!personalInfo) return dbRow?.title || 'CV utan titel'
    
    const { firstName, lastName, title: jobTitle } = personalInfo
    const fullName = [firstName, lastName].filter(Boolean).join(' ').trim()
    
    if (fullName && jobTitle) return `${fullName} – ${jobTitle}`
    if (fullName) return fullName
    if (jobTitle) return jobTitle
    return dbRow?.title || 'CV utan titel'
  }

  const fetchCVs = async () => {
    try {
      // Get access token for reliable auth
      const { data: { session } } = await supabase.auth.getSession()
      const accessToken = session?.access_token

      const response = await fetch('/api/get-user-cvs', {
        credentials: 'include',
        headers: {
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
      })
      const result = await response.json()
      
      if (result.success) {
        const mappedCVs = result.cvs.map((cv: any) => ({
          id: cv.id,
          title: extractCVTitle(cv),
          created_at: cv.created_at,
          updated_at: cv.updated_at,
          cvData: transformCVDataForThumbnail(cv),
        }))
        setCvs(mappedCVs)
      } else {
        console.error('Failed to load CVs:', result.error)
      }
    } catch (error) {
      console.error('Error fetching CVs:', error)
      toast({
        title: "Fel",
        description: "Kunde inte ladda dina CV:n. Försök igen.",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleDelete = async () => {
    if (!cvToDelete) return

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const accessToken = session?.access_token

      const response = await fetch(`/api/delete-cv?id=${cvToDelete}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
      })
      const result = await response.json()
      
      if (result.success) {
        setCvs(cvs.filter(cv => cv.id !== cvToDelete))
        toast({
          title: "Raderat",
          description: "CV:t har raderats.",
        })
      } else {
        throw new Error(result.error)
      }
    } catch (error) {
      console.error('Error deleting CV:', error)
      toast({
        title: "Fel",
        description: "Kunde inte radera CV:t. Försök igen.",
        variant: "destructive",
      })
    } finally {
      setShowDeleteDialog(false)
      setCvToDelete(null)
    }
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-white">
        <Header />
        <div className="max-w-7xl mx-auto px-6 py-12">
          <div className="flex flex-col items-center justify-center gap-6 py-20">
            <div className="text-center">
              <h1 className="text-3xl font-bold tracking-tight text-ink mb-3">Välkommen till CVfixaren</h1>
              <p className="text-ink-500 mb-6">Logga in för att se dina sparade CV:n</p>
            </div>
            <Button
              size="lg"
              className="px-8"
              onClick={() => {
                setIsSignupOpen(true)
                setPopupMode("login")
              }}
            >
              Logga in
            </Button>
          </div>
        </div>
        <SignupPopup
          isOpen={isSignupOpen}
          onClose={() => setIsSignupOpen(false)}
          onSignupSuccess={() => {
            setIsSignupOpen(false)
          }}
          onOpenLogin={() => setPopupMode("login")}
          mode={popupMode}
          setMode={setPopupMode}
        />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Header />
      
      <div className="flex flex-1 flex-col md:flex-row">
        {/* Sidebar (a tab row on phones) */}
        <aside className="border-b border-ink-100 bg-ink-50/60 md:w-64 md:flex-shrink-0 md:border-b-0 md:border-r">
          <nav aria-label="Konto" className="flex gap-1 px-3 py-2 md:flex-col md:py-6">
            <span
              aria-current="page"
              className="flex items-center rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-ink shadow-soft ring-1 ring-ink-100 md:py-3"
            >
              CV:n
            </span>
            <Link
              href="/profil/konto"
              className="flex items-center rounded-lg px-4 py-2.5 text-sm font-medium text-ink-500 hover:bg-white hover:text-ink md:py-3"
            >
              Mina sidor
            </Link>
          </nav>
        </aside>

        {/* Main Content Area */}
        <div className="min-w-0 flex-1 px-4 py-6 sm:px-6">
            {/* Header Bar */}
            <div className="relative flex items-center justify-between mb-6">
              <h1 className="text-2xl font-bold tracking-tight text-ink">CV:n</h1>
              {/* Sits in the gap under the heading, so the CV list does not move when it arrives */}
              <JobMatchCard result={jobMatch} variant="compact" className="absolute inset-x-0 top-full" />

          <div className="flex items-center gap-3">
            {/* View Toggle */}
            <div className="flex items-center border rounded-lg">
              <button
                onClick={() => setViewMode("grid")}
                className={`p-2 ${viewMode === "grid" ? "bg-gray-100" : ""}`}
                title="Rutnätsvy"
              >
                <Grid3x3 className="h-5 w-5 text-gray-700" />
              </button>
              <button
                onClick={() => setViewMode("list")}
                className={`p-2 ${viewMode === "list" ? "bg-gray-100" : ""}`}
                title="Listvy"
              >
                <List className="h-5 w-5 text-gray-700" />
              </button>
            </div>
          </div>
        </div>

        {/* CV Grid/List */}
        {isLoading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-10 w-10 border-2 border-ink-100 border-t-brand" role="status" aria-label="Laddar"></div>
          </div>
        ) : cvs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-6">
            <div className="text-center">
              <h2 className="text-xl font-bold text-ink mb-2">Inga CV:n än</h2>
              <p className="text-ink-500 mb-6">Skapa ditt första CV för att komma igång</p>
            </div>
            <Link href="/profil/skapa-cv?new=true">
              <Button size="lg">
                <Plus className="h-5 w-5 mr-2" />
                Skapa nytt CV
              </Button>
            </Link>
          </div>
        ) : (
          <>
            {viewMode === "grid" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                {/* Create New Card */}
                <Link href="/profil/skapa-cv?new=true">
                  <div className="border-2 border-dashed border-ink-200 rounded-xl hover:border-brand hover:bg-brand-50/40 transition-colors cursor-pointer group">
                    <div className="aspect-[3/4] flex flex-col items-center justify-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-ink-50 group-hover:bg-brand flex items-center justify-center transition-colors">
                        <Plus className="h-6 w-6 text-ink-500 group-hover:text-white" />
                      </div>
                      <p className="text-sm text-ink-500 group-hover:text-brand-700 font-semibold">Skapa nytt CV</p>
                    </div>
                  </div>
                </Link>

                {/* CV Cards */}
                {cvs.map((cv) => (
                  <div key={cv.id} className="group">
                    <Link href={`/profil/skapa-cv?id=${cv.id}`}>
                      <div className="ring-1 ring-ink-100 rounded-xl hover:shadow-lift hover:ring-ink-200 transition-shadow cursor-pointer overflow-hidden bg-white">
                        {/* CV Preview Thumbnail */}
                        <div className="aspect-[3/4] bg-ink-50 border-b border-ink-100 overflow-hidden">
                          <CVThumbnail cvData={cv.cvData} />
                        </div>
                        
                        {/* CV Info */}
                        <div className="p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <h3 className="text-sm font-semibold text-ink truncate">{cv.title}</h3>
                              {cv.updated_at && (
                                <p className="text-xs text-gray-500 mt-1">
                                  Redigerad {format(new Date(cv.updated_at), 'P', { locale: sv })}
                                </p>
                              )}
                            </div>
                            
                            <DropdownMenu open={openDropdownId === cv.id} onOpenChange={(open) => setOpenDropdownId(open ? cv.id : null)}>
                              <DropdownMenuTrigger asChild onClick={(e) => e.preventDefault()}>
                                <button aria-label="Fler val" className="p-1.5 hover:bg-ink-50 rounded-md sm:[@media(hover:hover)]:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 transition-opacity [@media(pointer:coarse)]:p-2.5">
                                  <MoreVertical className="h-4 w-4 text-gray-600" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem asChild>
                                  <Link href={`/profil/skapa-cv?id=${cv.id}`} className="cursor-pointer">
                                    Öppna
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-red-600 cursor-pointer"
                                  onClick={(e) => {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    setOpenDropdownId(null) // Close dropdown
                                    setCvToDelete(cv.id)
                                    setShowDeleteDialog(true)
                                  }}
                                >
                                  Radera
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>
                      </div>
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              /* List View */
              <div className="space-y-2">
                {cvs.map((cv) => (
                  <div key={cv.id} className="group">
                    <Link href={`/profil/skapa-cv?id=${cv.id}`}>
                      <div className="flex items-center gap-4 p-3 hover:bg-gray-50 rounded-lg cursor-pointer border border-transparent hover:border-gray-200 transition-all">
                        <div className="w-16 h-20 rounded border border-gray-200 overflow-hidden flex-shrink-0 bg-gray-50">
                          <CVThumbnail cvData={cv.cvData} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-sm font-semibold text-ink truncate">{cv.title}</h3>
                          {cv.updated_at && (
                            <p className="text-xs text-gray-500">
                              Redigerad {format(new Date(cv.updated_at), 'P', { locale: sv })}
                            </p>
                          )}
                        </div>
                        
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild onClick={(e) => e.preventDefault()}>
                            <button aria-label="Fler val" className="p-2 hover:bg-ink-50 rounded-md sm:[@media(hover:hover)]:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 transition-opacity [@media(pointer:coarse)]:p-2.5">
                              <MoreVertical className="h-4 w-4 text-gray-600" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link href={`/profil/skapa-cv?id=${cv.id}`} className="cursor-pointer">
                                Öppna
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-red-600 cursor-pointer"
                              onClick={(e) => {
                                e.preventDefault()
                                setCvToDelete(cv.id)
                                setShowDeleteDialog(true)
                              }}
                            >
                              Radera
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        </div>
      </div>

      {/* Delete Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="sm:max-w-md z-[100]">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold">Radera CV</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-sm text-gray-600 leading-relaxed">
              Detta CV kommer att raderas och tas bort från din lista. Du kan alltid kontakta support om du vill återställa det.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <Button 
                variant="outline" 
                onClick={() => setShowDeleteDialog(false)}
                className="px-6"
              >
                Avbryt
              </Button>
              <Button
                variant="destructive"
                onClick={handleDelete}
                className="px-6 bg-red-600 hover:bg-red-700"
              >
                Radera
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
