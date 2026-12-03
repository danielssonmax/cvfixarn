import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { Breadcrumbs } from "@/components/breadcrumbs"

import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Användarvillkor | CVfixaren.se",
  description:
    "Läs våra användarvillkor för att förstå dina rättigheter och skyldigheter när du använder CVfixaren.se.",
  alternates: {
    canonical: "https://www.cvfixaren.se/anvandarvillkor",
  },
  openGraph: {
    title: "Användarvillkor | CVfixaren.se",
    description: "Rättigheter och skyldigheter när du använder CVfixaren.se.",
    url: "https://www.cvfixaren.se/anvandarvillkor",
  },
}

export default function AnvandarvillkorPage() {
  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className="flex-grow container mx-auto px-4 py-8">
        <Breadcrumbs items={[{ label: "Användarvillkor", href: "/anvandarvillkor" }]} />
        <h1 className="text-3xl font-bold mt-4 mb-6">Användarvillkor</h1>
        <div className="prose max-w-none">
          <p>Välkommen till CVfixaren.se. Genom att använda vår tjänst godkänner du följande användarvillkor:</p>

          <h2>1. Användning av tjänsten</h2>
          <p>
            CVfixaren.se erbjuder verktyg för att skapa och redigera CV:n. Du får använda dessa verktyg för personligt
            bruk och för att skapa CV:n för dig själv.
          </p>

          <h2>2. Användarinnehåll</h2>
          <p>
            Du ansvarar för all information du lägger in i ditt CV. Se till att informationen är korrekt och att du har
            rätt att använda den.
          </p>

          <h2>3. Immateriella rättigheter</h2>
          <p>
            CVfixaren.se äger alla rättigheter till plattformen och dess design. Du äger rättigheterna till innehållet i
            ditt CV.
          </p>

          {/* DRAFT for the iOS app: the owner reviews this section (and the right of withdrawal) before it is published. */}
          <h2>4. Premium och betalning</h2>
          <p>
            Premium är en prenumeration som bland annat ger dig möjlighet att ladda ner ditt CV som PDF. Priset, hur
            ofta det debiteras och en eventuell gratisperiod visas innan du köper. Prenumerationen förnyas automatiskt
            tills du avslutar den. Det finns ingen bindningstid. Premium gäller för ditt konto, både på webbplatsen och i
            appen, oavsett var du köpte det.
          </p>
          <h3>Köp på webbplatsen</h3>
          <p>
            Betalningen görs med kort via Stripe. Du avslutar prenumerationen under Konto. Efter att du har avslutat den
            debiteras du inte igen.
          </p>
          <h3>Köp i appen för iPhone</h3>
          <p>
            Betalningen dras från ditt Apple-ID när du bekräftar köpet, eller när gratisperioden är slut om du har en.
            Prenumerationen förnyas automatiskt om du inte avslutar den senast 24 timmar innan den pågående perioden tar
            slut. Du hanterar och avslutar den under Prenumerationer i inställningarna för ditt Apple-ID. Frågor om
            debitering och återbetalning för köp i appen hanteras av Apple. För appen gäller också{" "}
            <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">
              Apples standardlicensavtal för appar (EULA)
            </a>
            .
          </p>
          <h3>Radera kontot</h3>
          <p>
            Du kan radera ditt konto under Konto. Då avslutas en prenumeration som du har köpt på webbplatsen. En
            prenumeration som du har köpt i appen avslutar du själv hos Apple, eftersom Apple sköter den betalningen.
          </p>

          <h2>5. Ansvarsbegränsning</h2>
          <p>
            Vi strävar efter att tillhandahålla en pålitlig tjänst, men kan inte garantera att den alltid fungerar
            felfritt. Vi ansvarar inte för eventuella förluster till följd av användning av vår tjänst.
          </p>

          <h2>6. Ändringar i villkoren</h2>
          <p>
            Vi förbehåller oss rätten att ändra dessa villkor. Större ändringar kommer att meddelas via e-post eller på
            vår webbplats.
          </p>

          <h2>7. Kontakt</h2>
          <p>Om du har frågor om dessa villkor, vänligen kontakta oss via vår kontaktsida.</p>
        </div>
      </main>
      <Footer />
    </div>
  )
}
