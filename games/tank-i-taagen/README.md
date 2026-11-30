# Tank i Tågen – find fjenden, før den finder dig

Du kører en lille grøn tank rundt i en landsby, en skov og en by, alt sammen set oppefra. Et sted ude i tågen gemmer der sig en eller flere fjendtlige tanke. Du kan kun se det, din tank har frit udsyn til. Alt bag huse, mure og træer er mørkt. Fjenderne følger præcis de samme regler, så du kan snige dig ind på dem.

Spillet øver at **tænke sig om, før man skyder**: Kanonen skal lades, efter hvert skud. Et forhastet skud betyder derfor, at du står forsvarsløs, mens fjenden lader sin.

## Sådan spiller du
Tank i Tågen er en del af [Spilleparken](../../README.md). Vælg spillet i parken, eller åbn denne mappes `index.html` direkte i en browser (dobbeltklik). Fra roden af repoet kan du også starte en lille server:

```bash
python -m http.server 8130
```

og gå til http://localhost:8130/games/tank-i-taagen/. 🏠-knappen i hjørnet fører tilbage til parken.

| Tast | Hvad den gør |
|---|---|
| ↑ ↓ | kør frem og bak |
| ← → | drej tanken |
| A D | drej kanontårnet (tårnet bliver ved med at sigte samme vej, mens du kører) |
| MELLEMRUM | skyd, når ringen om tårnet er grøn |
| X | læg en mine bag tanken (3 pr. bane) |
| P | pause |
| M | lyd til/fra |
| ESC | tilbage til menuen |

I menuen vælger du bane med **← →**. Nye baner låses op, efterhånden som du klarer dem. MELLEMRUM eller ENTER starter.

## Spillets regler
- **Ladning:** Efter hvert skud tager det 2,5 sekunder at lade kanonen. Ringen om tårnet og bjælken nederst fyldes op og bliver grønne, når der er ladt, og så siger det "klik-klak". Fjenderne skal også lade, og de er langsommere end dig.
- **Tåge og synslinjer:** Du ser kun det, der er frit udsyn til inden for din synsvidde. Det, du har set før, står gråt. Det, du aldrig har set, er helt mørkt. Fjenderne vises kun, når du kan se dem. Forsvinder en fjende, står der et stiplet **?** der, hvor du så den sidst.
- **Buske:** Man kan se ind i én busk, men ikke igennem to. En tank, der holder i en busk, kan kun ses helt tæt på. Det gælder både dig og fjenderne.
- **Fjendernes syn:** En fjende ser mest fremad, i retning af sit kanontårn (den svage røde kegle). Kommer du bagfra, opdager den dig først, når du er helt tæt på. Ser den dig, kommer der et rødt **!**.
- **Lyd:** Når du skyder, høres braget langt væk, og fjenderne kører derhen. Skyder en fjende ude i tågen, ser du et rødt **BANG!**, så du ved, hvor den er. Fjenderne taler også sammen over radioen.
- **Miner:** Der ligger skjulte miner på nogle baner. Din minesøger finder dem, når du er tæt på, og så bipper den og viser et ⚠. En mine koster et hjerte. Fjenderne kender deres egne minefelter, men ikke **dine** miner. En af dine miner ødelægger en fjende med det samme, og den kan ikke skade dig selv.
- **Hjerter:** Din tank tåler 3 træffere. Reparationskasser (hvide med rødt kors) giver et hjerte tilbage. Går tanken i stykker, prøver du bare banen igen.
- **Sigtehjælp:** Peger tårnet næsten på en fjende, du kan se, rammer skuddet lige på. Den stiplede linje viser, hvor skuddet flyver hen.

## Baner
1. Landsbyen · 2. Skoven · 3. Byen · 4. Minemarken · 5. Natten (kort synsvidde) · 6. Storbyen (3 fjender og en kanal)

## Stjerner
★★★ hvis du ikke blev ramt, ★★ med én skramme, ellers ★. Spillet husker den bedste stjerne pr. bane.

## Sådan ændrer du spillet
- **Baner:** `js/levels.js`. Hver bane er et lille tegnekort (`.` græs, `=` vej, `#` hus, `W` mur, `T` træ, `b` busk, `~` vand, `m` mine, `+` reparation, `P` dig, `E` fjende). Her ligger også synsvidden (`vision`), `night` og fjendernes `hp`, `reload`, `react` (betænkningstid før første skud) og `aimErr` (hvor meget de sigter forbi).
- **Din tank:** `PLAYER` øverst i `js/main.js` (hjerter, ladetid, fart). Der finder du også minesøgerens rækkevidde (`DETECT`) og sigtehjælpen (`AIM_ASSIST`).
- **Fjendernes syn og hørelse:** konstanterne øverst i `js/ai.js`.
- **Tågen:** `js/fog.js`. Synslinjerne beregnes med stråler (`RAYS`) fra tanken.

Låste baner og stjerner gemmes i browserens `localStorage` (`tankitaagen-*`).
