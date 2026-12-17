# Košarica

Lokalna aplikacija je v korenu projekta Trgovina. Odprite [Košarico](http://127.0.0.1:5173/) na računalniku, na katerem je zagnan strežnik. Za ponovni zagon po izklopu uporabite **Zaženi Košarico.cmd** ali v tej mapi zaženite `npm start`. Za delo s podatki v Neonu in ponudbami je potrebna internetna povezava.

## Vercel

Vercel streže vmesnik iz `local-dist` in zahteve za prijavo, sinhronizacijo in ponudbe prek funkcije `api/[route].ts`. Nastavite strežniško spremenljivko `DATABASE_URL` za okolje Production na obstoječo zbirko Neon in ponovno objavite aplikacijo. Povezave do zbirke ne vpisujte v odjemalsko kodo. Za prijavo uporabite isti račun kot v lokalni aplikaciji. Prva registracija je omejena na lokalni računalnik.

V spletni različici lahko poiščete izdelke, odprete njihove povezave in kopirate seznam. Samodejni prenos v okno Brave ostaja na računalniku z zagnano lokalno Košarico. Iskanje cen uporablja ločen strežniški Chromium. Pri nedosegljivih straneh je pregled lahko delen.

## Prva prijava

Na računalniku izberite **Ustvari račun**. Vnesite e-naslov in geslo z vsaj 12 znaki. E-naslov se uporablja kot uporabniško ime. Aplikacija ima en zasebni račun za vse vaše naprave. Nadaljnje registracije so izključene. Geslo shranite na varno, saj ponastavitev po e-pošti ni nastavljena. V nastavitvah sta odjava in izvoz podatkov.

V Neonu je shranjenih šest dogodkov iz prvotne aplikacije. Če so še prisotni vzorčni izdelki, njihove izmišljene cene odstranite z **Odstrani primer**. Izdelki z vašimi cenami ostanejo.

## Nakupovanje

- V **Moji izdelki** vpišite izdelek in točno pakiranje. Izdelke na seznam dodajte s plusom.
- V **Trgovinah** vključite priljubljene trgovine in svoje kartice. **Osveži akcije** na nakupovalnem seznamu preveri letake in spletne ponudbe Hoferja, Lidla, Spara in Tuša ter spletne cene priljubljenih izdelkov pri SPAR in dm. Imena izdelkov se pošljejo iskalnikoma vključenih trgovin. Preverjanje poteka po sklopih, število preverjenih izdelkov je prikazano pri trgovini. Letaki in izbrane kategorije dm se preverijo tudi ob prvem odprtju tisti dan in ob spremembi zbirke. V **Trgovinah** lahko vključite še dnevno iskanje po imenih za vsako spletno trgovino posebej. Vzorčni izdelki so izključeni.
- Če je pri ponudbi navedena dodatna znamka ali različica, označite **To je moj izdelek**. Izbira se shrani. Pri mlečnih izdelkih imajo prednost potrjene različice brez laktoze. Po potrebi izberite **Samo brez laktoze**.
- Akcijska cena velja do vključno navedenega datuma. Če iztek ni znan, se upošteva samo na dan opažanja. Podatek **Delno** pomeni nepopoln pregled. Prej potrjene veljavne ponudbe lahko ostanejo do izteka. Letaki z neberljivim besedilom in nejasnimi pogoji lahko vsebujejo dodatne ponudbe. Za Müller odprite letak in vnesite ali skenirajte ceno.
- Pod **Trgovine → Spletni nakup in prevzem** so bližnjice do izbranih izdelkov v dm. V trgovini dm opravite nakup in izberite prevzem. Aplikacija ne oddaja naročil. Znesek spletnega nakupa je vsota znanih cen za prikazane količine, brez stroškov dostave.
- Pod **Skeniraj račun → Izberi sliko** lahko naložite tudi posnetek naročila SPAR. Na sliki naj bosta vsaj dve postavki z vidnimi cenami in temnimi krogi s količinami na desni. Pri novem izdelku izberite **+ Nov izdelek** in preverite pakiranje. Oznaka 2 × 140 g na primer pomeni eno pakiranje dveh lončkov. Število kupljenih pakiranj je v krogu.
- Preden potrdite skeniran račun, preverite cene, izbrane izdelke in količine. Fotografije obdela brskalnik. Po potrditvi se kupljeni izdelki prečrtajo. Prečrtane izdelke shranite z **Zaključi nakup**.

## Načrt nakupa in primerjava pakiranj

V povzetku seznama izberite **Načrt nakupa**. Samodejni način pri 0 € izbere najnižji skupni znesek. Če vpišete 2 €, pri izbiri vsako dodatno trgovino ovrednoti z 2 €. Ob izenačenju izbere manj obiskov. Prikazani zneski vključujejo le cene izdelkov. Izberete lahko tudi omejitev števila trgovin ali posamezno trgovino, ki ima vse potrebne cene. Izbira se uskladi med napravami in posodobi razporeditev za spletni košarici. Če omejitve ni mogoče izpolniti, se pojavi opozorilo in seznam prikaže najcenejšo razpoložljivo možnost.

Načrt primerja še nekupljene izdelke z znano ceno za izbrano pakiranje. Izdelke brez cene našteje posebej. Pri več kot 12 neobveznih trgovinah uporabi približen izbor kombinacij. Cene se lahko razlikujejo glede na prevzemno mesto.

V podrobnostih izdelka so cene preračunane na kg, liter ali kos. Pri **Vnesi novo ceno** lahko vpišete drugo pakiranje istega izdelka. Drugačna pakiranja so namenjena primerjavi in ne spremenijo količin v načrtu. V spletni košarici SPAR lahko spremenjeno količino potrdite za posamezni nakup.

## Spletna košarica na računalniku

Na seznamu pod **Po trgovinah → Spletna košarica** ali v **Trgovinah** izberite **SPAR** ali **dm**. Tuš ostane na ročnem seznamu. Prenos poteka na računalniku z lokalnim strežnikom. V sistemu Windows se za trgovino najprej odpre Brave, če je nameščen na običajnem mestu. Če ni na voljo, aplikacija poskusi odpreti polni Chromium iz Playwrighta. Začasno okno nima dostopa do prijave iz vašega običajnega profila.

1. Izbrani so še nekupljeni osebni izdelki za to trgovino. Izdelke brez cene ali iz druge trgovine dodate prek **Dodaj še s seznama**. To ne spremeni izračuna na nakupovalnem seznamu.
2. S **Poišči** pošljete trgovini vpisano iskalno besedo. Predlogi upoštevajo vneseno velikost pakiranja. Pri drugačni velikosti pakiranja v SPAR lahko izberete prikazano skupno količino za ta nakup. Za 2 × 250 g in pakiranje po 200 g lahko na primer izberete 400 g ali 600 g. Izvirni seznam ostane nespremenjen. Košarica si zapomni povezavo za vsako trgovino posebej. Če rezultata ni, preverite ime in pakiranje. Izdelke za ročni nakup odkljukajte.
3. **Napolni košarico** odpre ločeno začasno okno trgovine in doda izbrane izdelke. Pri pakiranih izdelkih uporabite celo število pakiranj. Za tehtane izdelke SPAR vnesite težo v g ali kg. Košarica preračuna število prodajnih enot, na primer 2 × 500 g za 1 kg banan. Če izbrane teže ni mogoče dobiti brez zaokroževanja, jo pred prenosom spremenite na seznamu. Če trgovina ne potrdi vnosa, vrstico preverite ročno. Obstoječa košarica v običajnem brskalniku ostane ločena.
4. Pri SPAR je izbran osebni prevzem. V oknu SPAR izberite mesto in poslovalnico. Prenos se nadaljuje sam. Če se ustavi, v Košarici kliknite **Nadaljuj**. Počakajte, da se odpre košarica SPAR. Aplikacija tam preveri količine izbranih izdelkov. Če izdelka ne more potrditi, ga preverite ročno. V dm po prenosu izberite možnost prevzema in prodajalno. Po potrebi se prijavite neposredno v trgovini. Košarica ne potrebuje prijavnih podatkov trgovine.
5. Preverite končne cene, zalogo, morebitno embalažo, vsebino in količine. Naročilo oddate sami. Če okno zaprete, lahko začasno košarico izgubite. Prenos ne prečrta izdelkov.

## Telefon

Privzeti naslov 127.0.0.1 deluje na tem računalniku. Strežnik ni javno objavljen. Za dostop s telefona v zaupanja vrednem zasebnem omrežju je podprt dodaten naslov HTTPS. V datoteko .env.local vpišite LOCAL_HTTPS_IP z zasebnim IPv4 računalnika. Uporabite potrdilo, ki mu telefon zaupa in velja za ta naslov, v .private/local.crt ter pripadajoči zasebni ključ v .private/local.key. Po ponovnem zagonu odprite https://IP-RAČUNALNIKA:5173 v istem omrežju. Prvi račun lahko ustvarite samo na računalniku. Ne objavljajte zasebnega ključa ali vsebine .env.local.

## Razvoj

Za izvorno kodo uporabljajte **src/**, **server/** in **tests/** v korenu. Podmapa **kosarica/** je starejši projekt za Sites. Njegov objavljeni strežnik je umaknjen in vrača HTTP 410. Vtičnik Sites nima funkcije za izbris projekta in stare zbirke D1.

Uporabljajte Node.js 24.2 ali novejšega. Za novo namestitev zaženite `npm ci`, nato `npx playwright install chromium` za dm. Nastavite DATABASE_URL v .env.local. Ukaz `npm run db:setup` pripravi shemo kosarica. Na tem računalniku je to že opravljeno. `npm run dev` preveri tipe, zgradi aplikacijo in zažene strežnik. `npm test` zažene lokalne preizkuse brez pisanja v bazo. `node --env-file=.env.local tools/local-qa.mjs --prices --dm --vercel` preveri prijavo, iskanje cen v SPAR in dm ter usklajevanje načrta v ločeni začasni shemi Neon. Ob koncu odstrani le to testno shemo.

Strežnik streže samo local-dist. Brskalnik pošilja vnose lokalnemu API-ju, ki uporablja Neon Postgres. Podatki iz Sites so bili preneseni v shemo kosarica po vrstnem redu dogodkov. Zasebna varnostna kopija je v .private/sites-events.json. Mape .private, datoteke .env.local in dnevnikov ne objavljajte.
