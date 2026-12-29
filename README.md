# pingpox.com: Jadwal Turnamen Tenis Meja Indonesia

A Next.js 14 (App Router, TypeScript) site that lists table tennis (tenis meja / ping pong) tournaments in Indonesia.
Tournament pages are generated at build time from **`data/tournaments.json`**. The player directory reads **`data/players.json`**, which is an empty array until a separately approved update.

## Pages

- **`/`**: the list (**Daftar**) and the month calendar (**Kalender**), with search, the Kota / Provinsi and Bulan filters,
  and the "Hanya yang terkonfirmasi" and "Tampilkan yang sudah lewat" toggles. Filters live in the URL
  (`?tampilan=kalender&q=…&lokasi=c:Bandung&bulan=2026-12&konfirmasi=1&lewat=1&kal=2026-12`), so a filtered view can be shared.
- **`/turnamen/<id>`**: one page per tournament (Ikhtisar, Divisi, Pendaftaran, Sumber), statically generated with its own
  title and Open Graph tags. Unknown ids return the "Turnamen tidak ditemukan" 404 page.
- **`/pendaftaran`**: tournaments with registration open, soonest deadline first, with a province filter and "Hanya yang terkonfirmasi". "Open" means a `registration_deadline` date is set and has not passed and the event is not over (the data has no "opens on" date). Each card shows deadline, fee, categories and a button to the organizer's public registration page (`registration_url`, else a web-URL `contact`); a non-URL contact is shown as text unless it looks like a phone number. Tournaments without a deadline are only counted ("belum mengumumkan"), never listed. The home list also has a "Pendaftaran dibuka" toggle (`?daftar=1`).
- **`/pemain`**: player directory with search and gender, province, and category filters. With an empty `players.json` it shows "Data pemain segera hadir".
- **`/kursus`**: course packages and player evaluation from `data/courses.json` (empty packages and "segera hadir" until details are supplied; booking by contact only, no online payment).
- **`/lokasi`**: public directory of training locations and tournament venues, with search and a city filter. Sample training entries come from `data/venues.json` and are labelled "Contoh data / sample". Tournament venues from `data/tournaments.json` are labelled "Sumber publik" only when they have an http(s) source; community-only sources stay plain text and use "Info komunitas". Phone numbers and personal contacts are never shown.
- **`/tentang`**: public About page describing tournaments, coaching, venues, and community, in Indonesian and English.
- **`/hasil`**: tournament match results from `data/results.json` (empty matches and "segera hadir" until official results are supplied).
- **`/undian`**: public Draw & Bracket page. Pick a tournament and division (`?turnamen=…&divisi=…&bagian=kualifikasi|utama`). Qualification Draw (pools / grup) and Main Draw (knockout bracket) are separate tabs. Data comes from **`data/draws.json`**. Tournaments without a published draw show an empty state. A clearly labelled sample draw is included so the layout can be previewed. No login is required.
- **`/meja`**: event-ops table board (design preview): a card per table with status, category/round, players, live game score and set count, umpire and elapsed time, a summary bar, status and category filters, and the "Antrian pertandingan" queue with a local-only "Tugaskan ke meja" button. It reads **`data/courts-sample.json`**, clearly labelled "Data contoh"; there is no backend yet and nothing is saved.
- **`/pemain/<id>`**: one page per player id in `data/players.json` (header, stats, Hasil terkini, Riwayat turnamen). Unknown ids return "Pemain tidak ditemukan".

The look is a bold sports-site style inspired by event pages such as worldtabletennis.com, built only from original CSS
gradients and patterns: no third-party logos, photos, or assets are copied or hotlinked. Fonts are Barlow and Barlow
Condensed, self-hosted through `next/font`. The UI is in Indonesian and mobile-first.

Past/live flags, deadline flags, and countdowns use the visitor's current date in the browser, so they stay correct
between data updates even though the pages are static.

## Code map

```
app/layout.tsx                 nav, footer, fonts, site metadata
app/page.tsx                   list + calendar page
app/turnamen/[id]/page.tsx     detail pages (generateStaticParams, generateMetadata)
app/not-found.tsx              "Turnamen tidak ditemukan"
app/globals.css                the site stylesheet (Tailwind utilities on, preflight off)
components/TournamentBrowser.tsx   client: filters, URL params, list cards, calendar
components/TournamentDetail.tsx    client: detail body and section tabs
components/YouTubeEmbed.tsx     click-to-load YouTube player (youtube-nocookie)
components/LiveList.tsx        /live page body
lib/youtube.ts                 YouTube id parsing and embed URLs
components/EventParts.tsx      badges, deadline flags, dates, category grid
lib/data.ts                    reads and validates data/tournaments.json (build time only)
lib/draws.ts                   reads and validates data/draws.json (static import)
lib/tournament.ts              types, normalization, date helpers
data/tournaments.json          tournament data
data/players.json              player directory (empty array until approved)
data/draws.json                published qualification and main draws (plus a labelled sample)
data/venues.json               sample training venues for /lokasi
```

## Develop

```bash
npm ci
npm run dev      # http://localhost:3000
npm run lint
npm run build && npm start
```

Set `NEXT_PUBLIC_ENABLE_REFEREE_SCOREBOARD=false` to hide the referee scoreboard and keep the static sample scores on `/meja`. See `.env.example`.

## Data format (`data/tournaments.json`)


This is the same shape that Tournament Scout produces, so Scout's file can replace `data/tournaments.json` unchanged.
Scout's master copy lives at `/home/box/shared/tournament-scout/tournaments.json` (on the bot box). Copy it over `data/tournaments.json` in this repo.

```text
{
  "updated_at":  string, required   ISO 8601 date or datetime, e.g. "2026-11-17T20:50:00+07:00"
  "source_note": string | null      optional, free text about where the data came from
  "tournaments": array, required    may be empty []
}

tournament = {
  "id":                    string, required   unique slug, e.g. "kejurnas-tm-2026-jakarta"
  "name":                  string, required
  "start_date":            string | null      "YYYY-MM-DD"; null = date not announced yet
  "end_date":              string | null      "YYYY-MM-DD"; null = one-day event
  "city":                  string | null      used for the Kota filter, so keep spelling consistent ("Jakarta Selatan", "Bandung")
  "province":              string | null
  "venue":                 string | null
  "categories":            string[] | null    e.g. ["Tunggal Putra Umum", "Ganda Veteran 40+"]
  "registration_fee":      string | null      free text, e.g. "Rp150.000 per peserta"
  "registration_deadline": string | null      "YYYY-MM-DD"
  "registration_url":      string | null      optional: the organizer's public registration form or page (http/https). Chat-app links (WhatsApp, Telegram, LINE) are ignored
  "youtube_live":          string | string[] | null   optional: YouTube live stream(s) for the event, as 11-character video ids or YouTube URLs (watch?v=, youtu.be/, /live/, /embed/, /shorts/). Shown on the detail page ("Live / Video" tab) and on /live
  "youtube_videos":        string | string[] | null   optional: other YouTube videos (replays, highlights), same formats. Shown on the detail page only
  "organizer":             string | null
  "contact":               string | null      free text: official organizer contact from a public source only
  "source_urls":           string[], required at least one entry. http(s) URLs become links ("Sumber", or "Sumber 1", "Sumber 2", …);
                                              other text (e.g. "info komunitas, belum dikonfirmasi") is shown as plain text, not a link
  "date_found":            string | null      "YYYY-MM-DD", the date Scout found the entry
  "status":                "confirmed" | "unconfirmed"   anything other than "confirmed" shows a "Belum dikonfirmasi" badge
  "notes":                 string | null      shown under the details when present
  "sample":                boolean, optional  true = demo entry; shows a "Contoh data / sample" badge and a top banner
}
```

How the page handles the data:

- Optional fields that are `null`, missing, or `""` show as "Belum diumumkan".
- Events are sorted by `start_date`. Entries with `start_date: null` are listed last under "Tanggal belum diumumkan"; they are never treated as past and drop out when a month is picked.
- "Hanya yang terkonfirmasi" hides everything whose `status` is not `confirmed`. The count line reads e.g. "12 turnamen · 2 terkonfirmasi" for the cards currently shown.
- An event is "past" once its `end_date` (or `start_date` if there is no end date) is before today. Past events are hidden unless "Tampilkan yang sudah lewat" is ticked.
- The registration deadline is flagged as "N hari lagi" when it is 7 days away or less, and as "Pendaftaran ditutup" once it has passed.
- The Kota / Provinsi and Bulan dropdowns are built from the data (`city` and `province` as two option groups, and the month of `start_date`).
- YouTube fields (`youtube_live`, `youtube_videos`) are parsed by `lib/youtube.ts`: only a valid 11-character id, or a URL on youtube.com / youtube-nocookie.com / youtu.be that contains one, is kept. Anything else (other hosts, playlists, channels, text) is silently dropped, at most 6 per field. Videos are embedded through `https://www.youtube-nocookie.com/embed/<id>` behind a click-to-load facade: before the visitor presses play, the page only shows a lazy thumbnail from `i.ytimg.com`, and no YouTube player is loaded. The "Live / Video" tab and the `/live` entry appear only for tournaments that have at least one valid id; `/live` lists tournaments with `youtube_live` that are under way or ahead (live first) and shows an empty state otherwise. Do not add ids until a real stream or video exists.
- Only `http(s)` URLs are rendered as links. Text is HTML-escaped.
- For backwards compatibility the page also accepts `divisions` in place of `categories` and a single `source_url` in place of `source_urls`.

Example entry:

```json
{
  "id": "contoh-open-bandung-2026",
  "name": "[CONTOH] Kejuaraan Tenis Meja Terbuka Bandung",
  "start_date": "2026-12-12",
  "end_date": "2026-12-14",
  "city": "Bandung",
  "province": "Jawa Barat",
  "venue": "GOR Contoh, Jl. Contoh No. 1",
  "categories": ["Tunggal Putra Umum", "Tunggal Putri Umum", "Ganda Veteran 40+", "Pemula"],
  "registration_fee": "Rp150.000 per peserta",
  "registration_deadline": "2026-11-22",
  "organizer": "Panitia Contoh",
  "contact": "kontak@example.com (contoh)",
  "source_urls": ["https://example.com", "https://example.com"],
  "date_found": "2026-11-17",
  "status": "confirmed",
  "notes": "Entri contoh untuk pratinjau. Bukan acara nyata.",
  "sample": true
}
```

Never add an invented tournament without `sample: true` (names starting with `[CONTOH]`, sources set to `https://example.com`).

## Venue directory (`data/venues.json`)

`/lokasi` reads training venues from this file and also lists unique public tournament venues from `data/tournaments.json`. Contact, phone, and email fields are ignored even if present.

```text
{
  "updated_at": string,
  "venues": array
}

venue = {
  "id":          string, required
  "name":        string, required
  "kind":        "training" | "tournament"
  "city":        string | null
  "province":    string | null
  "address":     string | null
  "notes":       string | null
  "source_urls": string[]
  "sample":      boolean, optional  true = demo entry
}
```

Never add an invented training venue without `sample: true`. Never publish phone numbers or personal contacts.

### Privacy rule for published data

Only publish information that comes from a public web source. Never publish chat-group names, private-chat references, individual people's names, or personal phone numbers. Replace sources that exist only in community chats with the text `info komunitas, belum dikonfirmasi` (it is not rendered as a link), and set `contact` to `null` when it came from such a chat.

### Updating the data

1. Replace `data/tournaments.json`, keeping the shape above, and set `updated_at` to now.
2. Run the privacy check above, then validate the JSON: `python3 -m json.tool data/tournaments.json > /dev/null && echo OK`.
3. Commit and push to `main`. Vercel rebuilds and redeploys the site; new ids get their own detail pages automatically.

If the file is not valid JSON or `tournaments` is not an array, `next build` fails on purpose, so a broken data push
never replaces the live site. Check the Vercel deployment log if an update does not show up.

## Roadmap

[GitHub Issues](https://github.com/burubur/pingpox.com/issues) are the single source of truth for the pingpox.com backlog, feature requests and queued work. All planned work is grouped under seven epics:

| Epic | Scope | Status on `main` |
| --- | --- | --- |
| [#88 Authentication & Accounts](https://github.com/burubur/pingpox.com/issues/88) | Google sign-in, account types, roles and access, profile, notifications, superadmin | **In progress.** Live: Google sign-in and `/profil` (#41), hardcoded owner superuser, Normal User and Guest account types (#95), multi-role accounts with the active role switcher (#96). Next: role application flow on `/profil` (#97). Also open: #81, #51, #52, #69. `/notifikasi` is still a coming-soon page. |
| [#89 Multi-tenancy & Organizations](https://github.com/burubur/pingpox.com/issues/89) | Organization-scoped multi-tenant organizers, shared Match Management data across devices, event admin user management | **Queued.** Open: #49, #80, #83. |
| [#90 Tournament Management](https://github.com/burubur/pingpox.com/issues/90) | Module spec, participant lists, on-site registration and payments, poster templates, announcements, timelines, staffing, event types, replicable templates, data intake checklist | **Queued.** The `/kelola` Match Management trial (registration, player database, Excel/CSV import, divisions, seeding, draw) is live as a trial with data kept in the browser. `/pendaftaran` and `/poster` are live; `/peserta` is still coming soon. Open: #36, #40, #50, #53–#60, #82. |
| [#91 Match Scoring & Brackets](https://github.com/burubur/pingpox.com/issues/91) | Result entry and standings, public Draw & Bracket, match schedule and table assignment, bracket controls, `/meja` board, referee scoreboard with live sync, automatic table allocation, live streams per table | **In progress.** Public Draw & Bracket is live at `/undian` (#78): tournament and division pickers, Qualification Draw and Main Draw tabs, empty state when a draw is unpublished. Trial pages are live: `/meja` (example data), referee scoreboard behind `NEXT_PUBLIC_ENABLE_REFEREE_SCOREBOARD`, same-browser score overlay on `/meja` and `/live`, spectator view, YouTube live/video per tournament. Open: #77, #79, #84, #34, #35, #85, #86. |
| [#92 Public Pages, Profiles & Draw](https://github.com/burubur/pingpox.com/issues/92) | Rankings, results, player directory, news, How It Works guide, locations and About, partner video links | **Queued.** `/pemain`, `/hasil`, `/peringkat` and `/berita` exist but have no data yet. Open: #38, #70, #71, #75, #65, #66, #67. |
| [#93 Venues, Booking, Coaching & Hardware](https://github.com/burubur/pingpox.com/issues/93) | Venue and court management, trainee and trainer booking, course packages, coach offerings, player evaluation, pricing, membership, ball robot prototype | **Queued.** `/kursus` is still coming soon. Open: #61–#64, #39, #87, #68, #72, #73, #74. |
| [#94 Infrastructure, Data & DevOps](https://github.com/burubur/pingpox.com/issues/94) | Staging environment, contributor setup and merge rules, decision on stale issues #1–#3 | **Queued.** Open: #76, #37, #33, #1–#3. |

Already shipped and not tracked as open work: the site shell and events hub, the tournament schedule and calendar, `/pendaftaran`, `/poster`, the ID/EN language switch, the home shortcut menu and mobile tabs, and the GoatCounter pageviews.
