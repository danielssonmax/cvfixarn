# Underlag för Chrome Web Store

Granskade primärkällor 19 november 2026:

- https://developer.chrome.com/docs/webstore/troubleshooting/#udp-prominent-disclosure
- https://developer.chrome.com/docs/webstore/program-policies/user-data-faq
- https://developer.chrome.com/docs/extensions/develop/concepts/activeTab
- https://developer.chrome.com/docs/extensions/reference/api/scripting
- https://developer.chrome.com/docs/extensions/reference/api/storage

Den angivna avslagskategorin gäller information om databehandling och användarens godkännande, inte enbart antalet behörigheter. Googles FAQ anger uttryckligen att lokal behandling också måste beskrivas. Ett nytt paket garanterar inte godkännande; butiksbeskrivning, integritetsfält och faktisk funktion måste stämma överens. Det gamla tilläggets kod och hela avslagsmeddelandet fanns inte i detta projekt, så de har inte granskats.

## Titel

CVfixaren – Jobbmatchning

## Kort beskrivning

Jämför dina kvalifikationer med en jobbannons. Lokal textmatchning, tydliga krav och ingen överföring av dina uppgifter.

## Fullständig beskrivning, att klistra in

Se vilka krav i en jobbannons som kan matcha dina kvalifikationer och vilka du behöver kontrollera närmare.

Skriv dina kompetenser, erfarenheter, utbildningar, språk och behörigheter. Öppna en enskild jobbannons, till exempel i Arbetsförmedlingens Platsbanken, och klicka på ”Läs jobbannonsen”. Kontrollera texten och jämför sedan med din profil. Du kan också klistra in annonstexten själv.

Tillägget visar möjliga krav och meriter, markerar gemensamma ord och låter dig bekräfta vad du uppfyller. Du kan rätta kravtypen, ta bort en punkt och lägga till krav som saknas. Matchningen bygger på lokala textregler, inte AI. Den kan missa eller feltolka krav och avgör inte om en arbetsgivare kommer att bedöma dig som kvalificerad. Kontrollera alltid hela originalannonsen, särskilt erfarenhetsår, utbildningsnivå, språkkrav och behörigheter.

SÅ HANTERAS DINA UPPGIFTER

• Kvalifikationerna och annonstexten behandlas bara på din dator. Ingenting skickas till CVfixaren, AI-tjänster eller andra mottagare.
• Du godkänner behandlingen innan du börjar. Synlig text från den aktiva sidans huvudområde läses bara när du klickar på ”Läs jobbannonsen”. Om huvudområdet inte går att identifiera hämtas synlig sidtext som du kan redigera. Sidan måste vara laddad. Dolda element och formulärfält läses inte.
• Sidans rubrik och domän visas för att identifiera källan. Den aktiva flikens webbadress används tillfälligt för att kontrollera att sidan går att läsa. Ingen webbhistorik samlas in.
• Du kan frivilligt spara kvalifikationerna i tilläggets lokala Chrome-lagring. De synkroniseras inte till ditt Google-konto. Utan sparande försvinner de när tilläggsrutan stängs. Lokalt sparad text krypteras inte av tillägget.
• Godkännandets version och tidpunkt sparas lokalt. Annonstext, källuppgifter, resultat och svar sparas inte och försvinner när rutan stängs.
• Du kan radera alla sparade uppgifter och återkalla godkännandet i tillägget. Ingen inloggning, annonsering eller användningsspårning krävs eller används.

Tillägget fungerar med många vanliga textbaserade annonser, men inte alla webbplatser. Skyddade sidor, inbäddade annonser och PDF-filer kan behöva klistras in manuellt. Ingen åtkomst sker i inkognitoläge.

CVfixaren är en fristående tjänst och är inte ansluten till eller godkänd av Arbetsförmedlingen. Länken till CVfixaren.se öppnas bara efter ditt klick och för inte över kvalifikationer eller resultat.

## Single purpose

Att hjälpa användaren jämföra egna kvalifikationer med kraven i en enskild jobbannons genom lokal textmatchning och en redigerbar kravlista.

## Behörighetsmotiveringar

| Behörighet | Text till granskningsformuläret |
| --- | --- |
| activeTab | Temporary access to the user-invoked active tab only. After the user clicks “Läs jobbannonsen”, the extension reads visible job-ad text and displays the page heading and hostname. The active URL is used transiently to check the page scheme. No browsing history is recorded and no other tabs are inspected. |
| scripting | Runs the packaged, read-only text extractor in the active tab's main frame only after the user clicks “Läs jobbannonsen”. It does not modify the page or read form inputs. No remote scripts, continuous content scripts or background worker are used. |
| storage | Stores the disclosure version and consent timestamp locally, plus qualification text only if the user explicitly opts into local saving. No sync storage is used. Job ads and results are never persisted. Users can delete all local data and withdraw consent in the popup. |

## Integritetsuppgifter i utvecklarkonsolen

- Policy-URL efter publicering: **https://www.cvfixaren.se/chrome-extension-privacy.html**. Filen är förberedd i projektet, inte automatiskt publicerad. Använd inte webbplatsens allmänna policy som ersättning för tilläggets specifika information.
- Beskriv uttryckligen **website content** (annonstext och rubrik), **webbadress/domän för den aktivt valda fliken** och **användarinmatade kvalifikationer**. Om konsolen grupperar sidans URL/domän under **web history**, förklara att endast den aktivt valda sidans uppgifter behandlas tillfälligt, aldrig historik. Fritext kan innehålla personuppgifter trots uppmaningen att utelämna dem; gör inte en generell utfästelse om att tillägget aldrig hanterar personuppgifter.
- Gör inte påståendet ”hanterar inga användaruppgifter” med hänvisning till att allt är lokalt. Besvara de aktuella fältens exakta frågor om insamling, behandling och överföring utifrån beskrivningen ovan. Uppgifterna överförs inte ut från enheten.
- Ingen fjärrkod. Ingen försäljning, annonsering, kreditbedömning eller annan sekundär användning av uppgifter.
- Ange inga AI-funktioner eller garanterade kvalifikationsbedömningar som inte finns i denna version.
- Kontaktadressen i policyn följer projektets befintliga `support@cvfixaren.se`. Kontrollera att adressen bevakas och komplettera med registrerad företagsidentitet där konsolen kräver det.

## Reviewer instructions (English)

No account, subscription, API key or server is needed. All functionality runs locally.

1. Open the toolbar popup. No page is read on opening. Read the visible data-handling disclosure and click “Godkänn och börja” to consent.
2. Enter: “3 års erfarenhet av kundservice. Excel. Flytande svenska och god engelska. B-körkort.” Saving is optional and unchecked initially. Click “Använd mina kvalifikationer”.
3. Open any normal web page containing one job advertisement, reopen the popup if needed (save the profile first), then click “Läs jobbannonsen”. Only this click triggers script injection. Inspect/edit the text and click “Jämför med mina kvalifikationer”.
4. Alternatively, expand “Klistra in eller redigera annonstext” and paste the sample below. This needs no website or network access.
5. Review the requirements and choose “Jag uppfyller”, “Jag saknar” or “Osäker”. Change a row's type, remove it or add a missing requirement. Keyword matches are only hints, never automatic claims of eligibility.
6. Close/reopen: ad text/results are gone; the profile survives only if saving was selected. Uncheck local saving to remove the saved profile. “Radera data och återkalla” deletes all stored data and returns to the disclosure.
7. On chrome:// pages or the Web Store, reading fails with an actionable message and the manual-paste fallback stays available.

Sample ad:

```text
Kundservicemedarbetare
Om tjänsten
Du hjälper våra kunder med frågor om deras beställningar.
Krav
Minst två års erfarenhet av kundservice.
Goda kunskaper i svenska och engelska.
B-körkort.
Meriterande
Erfarenhet av Excel.
Erfarenhet av bokföring.
Vi erbjuder
En heltidstjänst i Eskilstuna.
```

## Före inskick

1. Kör testerna, paketera och smoke-testa paketet. Prova även manuellt i vanlig Chrome på aktuella Platsbanken-annonser och någon annan jobbsida.
2. Publicera policyfilerna med webbplatsen och öppna den angivna adressen utloggad. Fyll i policyfältet i konsolen.
3. Ladda upp `build/chrome-extension/cvfixaren-jobbmatchning-1.0.0.zip`. Paketet har manifestet direkt i roten.
4. Ta aktuella skärmbilder från tillägget för butikens bildfält. Testbilder i `build/chrome-extension/screenshots` visar faktisk UI med exempeldata. Anpassa till konsolens aktuella bildkrav utan att ändra vad tillägget påstår sig göra.
5. Fyll i beskrivning, single purpose, behörighetsmotiveringar, databehandling och granskarinstruktioner. Om du uppdaterar ett befintligt Web Store-objekt måste versionsnumret vara högre än det redan uppladdade. Det gamla versionsnumret är inte känt här.

Ingen publicering, signering eller inskickning till Chrome Web Store görs av byggskripten.
