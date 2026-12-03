# CVfixaren – Jobbmatchning

Fristående Chrome-tillägg (Manifest V3) för att jämföra egna kvalifikationer med en öppen jobbannons. Ingen server, inloggning, API-nyckel eller AI-leverantör behövs. Webbappen använder inte tilläggets profil och tillägget använder inte webbappens konton.

## Installera lokalt

1. Kör `npm run extension:package` i projektroten. ZIP och en uppackad kopia skapas i `build/chrome-extension/`.
2. Öppna `chrome://extensions` i Chrome och slå på **Utvecklarläge**.
3. Klicka **Läs in okomprimerat tillägg** och välj `build/chrome-extension/unpacked`.
4. Fäst tillägget i verktygsfältet. Godkänn databehandlingen och skriv dina kvalifikationer.
5. Välj om du vill spara dem, klicka **Använd mina kvalifikationer**, öppna en enskild jobbannons och klicka **Läs jobbannonsen**.
6. Kontrollera den hämtade texten och klicka **Jämför med mina kvalifikationer**. Bekräfta kraven eller korrigera kravtyp. Inklistrad text fungerar även när sidan inte kan läsas.

Popupen stängs av Chrome när den tappar fokus. Spara därför profilen om du vill återanvända den mellan annonser. Annonstext och resultat försvinner när popupen stängs, även om profilen sparas.

## Avsiktliga begränsningar

- Detta är regelbaserad svensk textmatchning med ett mindre synonymregister och visst stöd för engelska uttryck. Den är inte en språkmodell eller en säker bedömning av behörighet.
- Den hittar möjliga krav i texten, skiljer uttryckliga krav från meriter och lämnar otydliga formuleringar öppna. Den kan missa krav och ta med irrelevant text.
- Ordträffar räknas aldrig som uppfyllda krav. Användaren bekräftar varje punkt. Ingen kvalifikationsprocent eller sannolikhet att bli anställd beräknas.
- Nivå, utbildningars likvärdighet, erfarenhetsår, alternativa behörigheter och komplicerade formuleringar behöver kontrolleras. Hela originalkravet visas.
- Läser bara synlig text i huvudramen. Ingen åtkomst till iframe-innehåll, PDF-läsaren, stängda shadow roots, Chrome-inställningar eller Chrome Web Store. Ingen kringgång av inloggning eller skydd. Dynamiska sidor måste ha laddat klart.
- Högst 6 000 tecken i profilen och 24 000 i annonsen. De första 40 identifierade punkterna visas. Avkortning markeras. Användaren kan lägga till, ta bort och ändra krav.

## Integritet och behörigheter

`activeTab`, `scripting` och `storage` är de enda behörigheterna. Inga värdbehörigheter, automatiska content scripts, bakgrundsprocesser, cookies, historik, clipboard, notifications, tabs-behörighet eller webRequest. `chrome.tabs.query` för den aktiva fliken behöver inte behörigheten `tabs`.

Starten visar information om lokal behandling och inväntar ett aktivt godkännande. `chrome.storage.local` innehåller bara godkännandets version/tid och eventuell frivilligt sparad profil. `setAccessLevel(TRUSTED_CONTEXTS)` hindrar den injicerade sidläsaren från att läsa profilen. Profilen skickas aldrig in i webbsidan. Annonser och resultat ligger enbart i popupens minne. Inga synkroniserings-API:er används. CSP har `connect-src 'none'`; alla skript, bilder och stilar är lokala. Popupen bygger resultat med `textContent`, aldrig HTML från annonsen.

`Radera data och återkalla` rensar både lokala uppgifter och aktuell jämförelse. Uppdatera `CONSENT_VERSION` i `popup.mjs` om databehandlingen ändras. Ändrad version kräver nytt godkännande och rensar tidigare profil.

## Utveckling och kontroller

```sh
npm run extension:test
npm run extension:package
npm run extension:smoke
```

Matchningstesterna körs med Nodes inbyggda testverktyg. Smoke-testet använder projektets Puppeteer, ZIP-verktyget som ingår i dess beroenden och en separat tillfällig Chrome-profil. Det packar upp den verkliga ZIP-filen, jämför filerna och testar tillägget med samtycke, profilval, verklig skriptinjektion, formulär/dold text, manuell inmatning, fel, radering och nätverksfri behandling. Annonsen är en lokal testfixture, inte en liveannons. Inga konton behövs. Testet kräver en ny Chrome med CDP-kommandot `Extensions.triggerAction` (verifierat med Chrome 157). På Windows används installerad Chrome. Sätt `CHROME_PATH` för en annan körbar fil. Denna begränsning gäller testautomatiseringen, inte tilläggets Chrome 102-minimikrav.

ZIP-filen skapas från en uttrycklig fillista och innehåller inga tester, källhemligheter, dokument, node_modules eller webbappfiler. Ikonerna genereras från projektets befintliga `app/icon.png` med Sharp. Tillägget behöver inga npm-paket vid användning.

## Publicering

Se [WEBSTORE.md](WEBSTORE.md) för färdig butikstext, behörighetsmotiveringar och granskarinstruktioner. Paketkommandot skapar även `public/chrome-extension-privacy.html` och tillhörande CSS från tilläggets policy. Publicera dessa med webbplatsen och kontrollera den publika policyadressen före inskick. Tilläggets funktion kan testas utan att webbplatsen publiceras.
