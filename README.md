# Agent Avenue: Infinity Edition 🕵️∞

Online igra za dvoje (neslužbena fan verzija društvene igre *Agent Avenue*, advanced mode).
Bez ovisnosti — samo Node.js (>= 18). Server: HTTP + Server-Sent Events.

## Šta je drugačije
- Ploča: 4 polja gore, 4 dolje, lijevo i desno po 5 (4 + home). **2 Black Marketa** u dijagonalnim uglovima.
- 38 agent karata (6× Double Agent, Enforcer, Codebreaker, Saboteur, Daredevil, Sentinel + Sidekick + Mole).
- **18 Black Market karata, sve beskonačne (∞)** – nema jednokratnih (munja) karata.
- Najviše **2** akcione karte po igraču; treću moraš zamijeniti, a stara ide na dno špila Crne tržnice.
- Ostala pravila prate advanced mode iz pravilnika.

## Pokretanje lokalno
    node server.js        # http://localhost:3000
    node test/cards.js    # testovi pravila i svih karata
    node test/sim.js 2000 # simulacija nasumičnih partija

## GitHub + Render
1. Napravi prazan GitHub repo i pošalji sadržaj ovog foldera:
       git init && git add . && git commit -m "Agent Avenue Infinity"
       git branch -M main
       git remote add origin https://github.com/TVOJE-IME/agent-avenue.git
       git push -u origin main
2. Na render.com: **New → Web Service** → poveži repo.
   - Runtime: Node, Build Command: `echo ok` (ili prazno), Start Command: `node server.js`
   - (Ili **New → Blueprint** – `render.yaml` je već u repou.)
3. Kad se deploy završi, otvori link, klikni **Napravi sobu** i pošalji prijatelju link s kodom.

Napomene: na besplatnom Renderu servis „zaspi" nakon ~15 min neaktivnosti (prvo otvaranje traje ~50 s),
a restart briše aktivne sobe (stanje je u memoriji). Osvježavanje stranice tokom partije je sigurno.

## UI v2 (changelog)
- Ispravljen prikaz karata: slika agenta se više ne siječe na pola (`object-fit: contain`, apsolutno pozicioniranje).
- Ispravljene ikone kretanja u arsenalu (uzrok: `--w` u postotku kvario `font-size`) + bedž trenutnog nivoa na kartama u igri.
- Slike konvertovane u WebP i obrezane (2,5 MB → ~370 KB). Originali su u `_originals_png/` (ne serviraju se).
- Glatke animacije: hod figura sa skokom i +N/−N oznakama, nove karte u ruci/arsenalu, bez treperenja.
- Zvuk (🔊 uklj/isklj), tipke: `1–9` odabir karte, `Enter` odigraj, `Esc` zatvori; naslov taba pokazuje kad si na potezu.
- Server: gzip, keširanje slika, WebP MIME.
