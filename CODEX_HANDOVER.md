# Max Guo’s personal website | Codex project handover

Snapshot taken 24 December 2026. This is a guide for continuing development, not a list of changes to implement. Max’s latest request and the actual checkout take precedence over this snapshot. Earlier conversations include experiments that were deliberately reversed.

## Start here

The paired Codex and Claude chats use the local project name `personal-website`. Keep one editor per file and leave mailbox credentials out of project files.

- The repository is Maxingz.github.io. The public portfolio is [maxingz.github.io](https://maxingz.github.io/). The second version lives at the repository root. The original website is preserved in `archive/`.
- Start each session with `git status --short --branch`, `git log -3 --oneline` and a scoped diff for the files you plan to touch. Check for local project instructions. Preserve Max’s edits, including work in progress on unrelated features.
- At handover, local `main` was at `f15ad4e` (“updated the resume”), tracking `origin/main`. The three existing modified files were `analytics-worker/pages.mjs`, `analytics-worker/worker.mjs` and `analytics-worker/worker.test.mjs`. They contain the **Remove visitor** feature. It exists locally and passed tests. A fresh clone of that commit alone will miss those edits. Keep the working tree or transfer the diff if moving machines.
- No remote comparison, production login, deployment or live database operation was performed for this handover. Git status reports the locally known remote branch. Check the live environment separately when needed.
- There are two release paths. GitHub Pages serves the portfolio. A separate Cloudflare Worker serves the private analytics dashboard and talks to D1. Pushing HTML does not deploy the Worker. Deploying the Worker does not publish portfolio edits.

## How Max likes to work

This is an engineering portfolio with a personal voice. The point of the second version is to show creativity, interests and engineering judgement beyond what fits on a résumé. Each page has a distinct interaction. Keep the site easy to navigate and the text readable when animations are inactive.

- Make focused edits directly in the project. Preserve working interactions, spacing, content and unrelated changes. Avoid broad rewrites, framework conversions, new dependencies or redesigns for small requests.
- Keep Max’s first-person wording, humour, anecdotes and Canadian spelling. Lightly fix grammar, repetition and flow. Avoid generic promotional copy. Do not invent achievements, dates, project specifications or city lore.
- The overall site uses warm cream, orange, dark type and light orange fills. Maxipolis has its own navy, glassy blue, mint and white map design. Match a nearby component before creating a new style.
- Max often works by marking up screenshots. A circle usually marks the exact target, a line leads to the caption, and an arrow shows the intended move. Red markup is guidance, not the desired colour. Check the actual source frame and account for cropping, browser chrome and scale.
- Use a **full-size desktop window** for visual review, including when using VS Code’s browser. Also try a narrow viewport. Check at normal browser zoom and respect user-controlled zoom. A small docked preview is a poor guide to desktop proportions. Chrome is the reference for video playback because some clips have worked there while failing inside VS Code.
- Explain what changed and what was tested. Distinguish local edits, commits, pushes and deployments. Do not assume a request to edit includes publishing. Avoid amending published history, force-pushing or discarding local changes.

## Repository map

| Entry | Implementation and dependencies |
| --- | --- |
| `index.html` | Landing page and About sections. `hero-pattern.js` draws the hero. `navigation.js` handles shared navigation and much of the home page. |
| `resume.html` | Embedded PDF and direct fallback link under `assets/resume/`. |
| `projects.html` | Project write-ups, `projects.js` for reveals and expansion, `project-rope.js` for the hanging navigation. |
| `interests.html` | Hobby data and INFO templates, `interests.js` for the seesaw, basket, discovery and hints. |
| `contact.html` | Contact links and cards, `contact-copy.js` for copying, `contact-water.js` for physics and rendering. |
| `simulations.html` | Cities: Skylines and Space Engineers, shared `projects.js`, plus `simulations.js` and `simulations.css` for the interactive map. |
| `hangar.js`, `assets/simulations/megahauler/` | The ships side by side under Projects in Space Engineers, and the 3D viewer for both ships. The folder is a generated copy, see below. |
| `styles.css` | Shared layout, components, breakpoints and most page-specific styling. Check later overrides and media queries. |
| `visitor-tracker.js`, `visitor-tracker.css` | Public MG dashboard link and browser tracking, included on all six active pages. |
| `analytics-worker/` | Independent server-side dashboard, D1 migrations, configuration and tests. |
| `assets/`, `archive/` | Current page assets and preserved first site. The live site still uses `archive/selfportrait.jpg`, the archive iframe and images in `archive/simulators/`. Search references before moving assets or deleting apparently old directories. |

The public site is static HTML, CSS and vanilla JavaScript. It needs no application build or package install. The header and resource tags are repeated across the six HTML files. Search all six when changing a shared link, version or menu. Keep script order and page guards intact. The distinction between `simulations.html` and legacy `simulators/` matters. GitHub Pages paths are case-sensitive even when a local Windows preview works.

## Page behaviour to preserve

### Home and About

- The orange hero has a cursor-warped wave pattern, jokingly compared to salmon, and an animated scroll cue. Scrolling transitions to About Me. Keep the portrait visually centred between the bottom of the page selector and the viewport bottom. Preserve the crossfade, transparent section backgrounds and aligned headings.
- Most loads show the regular graduation portrait. `navigation.js` enables eye tracking with probability 1 in 10 per load. The inline SVG uses a face mask, iris crops and shaded eyes. Movement is relative to the eyes and follows the pointer across the page. The inverse SVG screen transform handles scaling. Never leave a forced test mode on.
- The section index covers About Me, Website, Skills, Work Experience (Expanded), Archive and Sources of Inspiration. Keep work entries smoothly collapsible in both directions. Check hover popovers, section position, header transitions and anchor offsets after shared layout changes.
- Inspiration links such as [tsubi.club](https://tsubi.club/) belong in Sources of Inspiration on the home page. The Archive preview opens the original site.

### Résumé

The current PDF is `assets/resume/Max_Resume.pdf`. Both the embedded source and fallback link in `resume.html` use `?v=b8a44535b8a1` at this snapshot. When replacing it, verify the supplied PDF and copied file match, update both URLs together, and check embedding and direct opening. Leave archived versions alone.

### Projects

Newest first. The order is Personal Website V2, Personal Website, Self-Balancing Inverted Pendulum Robot, Remote Control Metal Detecting Robot, Submarine Bot and SumoBot. V2 has Interactive Design. The pendulum uses OnShape. SumoBot is Max’s Grade 12 introduction to engineering, including the team of four, the painstakingly sanded wedge and the tournament win.

Copy the existing `details.project-entry[open]` structure with a unique stable ID, `summary.project-toggle`, arrow, `.project-title`, `.project-skills` containing individual `.project-skill` tags, and `.project-body`. Preserve the project’s actual subsections. Titles are unnumbered, stay dark on hover, and show skill tags even when collapsed. Text and images reveal progressively on first view. Check both opening and closing after animation edits.

The right-hand rope builds its links from project entries. It drops to roughly 90% of the viewport, swings in segments and has a trapezoid cap with a short tail. Drag by holding the rope at the grabbed point without snapping to a joint. The light orange tags hang from brown pivot dots and settle under gravity. Check new entries appear automatically, are evenly spaced, and navigate to the right section. Watch for rope bleed-through on hover.

### Interests

The Happiness Seesaw uses the archived rating-bar artwork, seated figure, open basket and foreground black slider. Dragging creates an image tile. The basket accepts drops from above with some horizontal tolerance. Only a successful basket drop reveals INFO on the left and interest and skill on the right. The rating sets the tilt around 5.5, with higher ratings tipping right. A tile can be grabbed again and tossed off-screen.

Edit each hobby’s `template.activity-info` in `interests.html`. Preserve the identifiers used for discovery. The first five cards are Wordle, skiing, snowboarding, archery and eating good food. Food is rated 10. Polytopia is the retained board game.

- `interests-discovered-activities-v1` remembers which cards can show stats after reload.
- `interests-hints-seen-v1` controls first-visit tips. The question mark toggles all four, including “Drop me into the basket!” on the first card. Closing one should leave the others in place. Hints overlay the layout without adding margins.
- Test first visits in a separate profile or clear only the relevant test keys. Clearing all production site data also resets the analytics identity and opt-out.

### Contact

Two draggable contact cards sit submerged in orange soda. Preserve their resting positions, lateral collisions, limits at the page edges and beneath the navigation, strong upward launch after a deep drag, and damped return. Moving cards create waves and bubbles. Resize changes the ice population. Two light blue crack stages precede shattering on the fourth sufficiently hard hit.

Copy controls exist per field and for each entire card. Keep the translucent orange copy symbol. Email uses `mailto:` and phone uses `tel:`. The browser and device choose the handler. Check that links and buttons still work without starting a drag, and that resizing cannot create an endlessly growing page.

## Simulations and Maxipolis

The Cities: Skylines writing covers Traffic, Public Services, Scaling Issues, an educational perspective and My Old City. Preserve the collapsible sections and the Space Engineers content. The old standalone clip gallery was intentionally removed. **Maxipolis** is a metropolitan region of cities and communities. Its names do not imply the same roles as their real-world counterparts. The earlier working name was Gurtville.

### Maxipolis 3D study (local only)

Current local airport candidate is `MNK-v4.html` in the Maxipolis study folder. Preserve the V3 and V2 originals. With the V2 assets and airfield maps present, run `end-wall.py` with mnk-tools on PYTHONPATH, then `node access-v4.cjs`, `node buildmnk-v4.cjs` and `node validate-v4.mjs`. The builder combines `concourse-v4.js`, `landside.js`, `apron-v4.js`, `jets-v4.js`, `terrain-v4.js` and `sectors-v4.js` with the existing scene. The 12 exposed concourses use the rounded Style C end mesh. Two internal connector segments intersected the terminal shell and are omitted. The apron, parked jets at four gates, static road traffic, structures and greenery are illustrative. Culling uses spatial batches and a coarser overview terrain grid. The local HTML is 12.02 MB (5.02 MB gzip). `airport-metrics.cjs` generates browser diagnostics for V3 and V4. Triangle and draw counts are not hardware frame rates. Check redistribution rights before publishing game assets.

Earlier local preview `MNK-v3.html` reuses V2 models with an airfield from `airfield.js`. With `mnk-tools` on PYTHONPATH run `airfield-maps.py` for the two installed runway and taxiway textures, then `node buildmnk-v3.cjs` and `node validate-v3.mjs`. The apron follows the MNK clip. Its outline, taxiway fillets, stand lines and lights are approximate. The paths follow 20 saved runway segments and 58 taxiway segments. The comparison capture `v3-ref.png` uses the rotated overhead footage angle. V3 is 11.96 MB (4.99 MB gzip). Keep all builds local.

Previous airport preview is `MNK-v2.html` alongside the original. With `mnk-tools` on PYTHONPATH, run `extractmnk-v2.py`, then `node buildmnk-v2.cjs` and `node validate-v2.cjs`. Use these directly. The materials use baked paint masks and approximate daylight highlights, plus packed normal and specular maps. Geometry uses 16-bit storage and a lookup for outlying UVs. The standalone file is 11.55 MB (4.69 MB gzip). Estimated V2 airport texture memory is 99.5 MB including mipmaps.

Max confirmed the orientation with MNK above Metrotown. Preserve the save-to-viewer transform (x, y, z) → (z, y, x) for geometry, labels and camera targets.

The separate local `MNK.html` study beside `Maxipolis.html` adds 22 meshes and 14 shared WebP colour maps from the installed Airports assets. In that folder, `mnk.py` and `extractmnk.py` use UnityPy in `mnk-tools` to build `mnk-assets.json` from sharedassets114.assets and raw.json. Run `node buildmnk.cjs` to bundle with `mnk-render.js`. The static study is 13.06 MB or 4.67 MB gzipped. Concourse bends, paving, materials and surrounding scenery remain approximate. Keep the extracted assets local. Public redistribution permission has not been verified.

Max confirmed the Cities: Skylines 1 Steam save `GurtvilleCorruptFree.crp`. Preserve the current city videos and district map until Max chooses a replacement. The standalone study is in `C:/Users/aweso/.codex/visualizations/2026/12/24/01a2a987-129f-7953-ad60-5be9cd5334d3/maxipolis/Maxipolis.html`. Its sibling files hold the read-only extraction work, viewer source and packer. No game launch or mod installation was required. The decoder uses offsets specific to this save. Revalidate them before using another snapshot.

The prototype starts at MNK Airport. It uses saved terrain, lots, network segments and 47 transit lines with 514 stop entries. Paths follow approximate segment centrelines with 12 short bus joins. The services layer identifies 282 facilities by prefab name across eight categories. Heights, planes, water and road widths are illustrative. No original building meshes, traffic simulation or coverage calculations are included. Keep raw save data local.

### Space Engineers and MEGAHAULER

**The hangar and subsections (25 December 2026, local only).** Max asked for the Space Engineers text in subsections that start closed, like Cities: Skylines, and for the 3D ships up front. ABOUT, PROJECTS and CONCLUSION stay open, as in Cities: Skylines. Paragraphs are word for word as before.

- Each ship is one list item in `.hangar-ships`: `data-viewer` (its 3D page), `data-sheet` (36 small pictures, 6 by 6), `data-cell` (one picture's size in pixels) and `data-metres` (how many metres its width covers). A new ship is one more item and one more write-up.
- **The row chooses the write-up (25 December, later, Max's request).** The hangar sits under PROJECTS. Each ship's text is a `<section class="hangar-story">` below it (`space-mega-hauler`, `space-msb-1`), named by the ship's `data-story`. `hangar.js` makes the ships tabs and shows only the chosen one's section, 0.7 s after a switch, when the row has stopped. It then sends `toggle` to the project so `projects.js` finds the new lines; without that the text stays invisible. A link to a section's id chooses that ship, and closes an open 3D view first. Switching by hand then removes that link from the address, so following it again works. Without JavaScript both sections show, with their headings. Copy from before: `megahauler-viewer-backup/v27-site-before-ship-tabs`.
- All ships are drawn at one scale. The chosen one is lit, never enlarged, so the size comparison stays true.
- The sheets come from `tools/turntable.js` in the viewer folder and load when the hangar is near the screen. No model loads before Explore in 3D, and only one viewer is open at a time.
- `hangar.js` replaces `megahauler-embed.js`. The older notes below about the frame still apply. MSB-1's page is `assets/simulations/megahauler/msb.html`, sharing the viewer and Three.js.

The interactive Three.js viewer is developed in `C:\workspace\megahauler-viewer`. On 24 December 2026 Max approved adding it to the local Simulations page. It is in the working tree only: not committed, pushed or published. Claude maintains the preview page and controls. Codex maintains the models and blueprint data. Preserve the original export and blueprint, regenerate from working copies and back up the current models before replacing them.

- **Integration decision.** The viewer runs as its own page, `assets/simulations/megahauler/index.html`, in an iframe, so its styles and scripts cannot affect the site. `hangar.js` swaps the hangar for the frame when Explore in 3D is pressed, and nothing downloads before that. The frame reports its height and asks to fill the window on phones. A failed load brings the picture back with a short message. Styles are at the end of `simulations.css`.
- Do not edit files in `assets/simulations/megahauler/` by hand. Edit them in the viewer folder, run `node copy-to-site.cjs` there, then update the frame address in `simulations.html` with the version it prints. Three.js 0.188.0 and its MIT licence are included. `HANDOVER.md` in the viewer folder has the details.
- Before publishing, Max should confirm the rights to share models and textures derived from the game and its mods.
- The viewer loads `megahauler.glb` on demand and fetches `hub.glb` separately when the visitor enters the crew quarters. Both use the same coordinates in metres. Keep the 15 ship group names in sync with `systems.json`. The hub keeps the original furniture geometry and separates `hub_shell`, `hub_interior` and `hub_machinery` so the viewer can hide the central conveyors and O₂/H₂ generators.
- **High version, 24 December 2026.** High was rebuilt with full surface maps (about 35 MB a file, replacing the earlier 28 MB target) and draws sun shadows and corner shading through `high.js`. Light is unchanged. Auto drops the extra drawing first on slow devices.
- The current exports use Meshopt compression, mesh quantization, GPU instancing and WebP textures. Repeated parts share geometry. The whole ship retains full engine and thruster detail and simplifies some structures and fittings. The 28 MB limit applies to each file. Desktop browser checks covered the ship, room selection and both decks. Mobile GPU performance is unverified.
- Automation shows production and repair equipment. Life support shows the generators and vents. Each view includes its own conveyor routes and the shared trunk. These groups follow shortest paths in the saved blueprint. Actual flow depends on game state. The bounds in `rooms.json` describe fixtures. Living and dining room labels are medium-confidence interpretations.
- The preview also has lightweight variants, `megahauler-light.glb` and `hub-light.glb`, with matching system and hub group names. The shared `parts.json` gives block centers and axis-aligned occupied cell sizes in GLB metres for 332 blocks across eight model groups. Preserve the exported subgrid poses when refreshing it. Of three enclosed door pairs, only the lower-deck exit at (12.5, 65, 0) has an explicit airlock sign. The other two have descriptive door labels. No in-game pressure test has been performed.

### Map and video lifecycle

1. `assets/simulations/cities-skylines/Overlook.mp4` plays muted and loops while visible. As it approaches the middle of the screen it expands to fill the viewport, holds, then shrinks. The normal-motion slot uses the larger of natural height and viewport height plus half a viewport. Keep the writing above and below reachable. Preserve the animated scroll cue and reduced-motion handling.
2. `createDistrictMap` generates straight-edged SVG regions, pins and labels. Adjacent boundaries should share coordinates. Hover raises only the coloured polygon and its shaded sides, with less lift near the horizon. The pin rises too. Other regions and pins disappear, the name moves up, and the description appears between name and pin. Clear on exit, scroll and scene changes. The underlying footage stays stationary.
3. Clicking a region opens the detail viewer with a fade between scenes. Avoid zoom, blur, black click rectangles and stuck loading states. Preserve keyboard focus visibility. City names appear at top centre. Inland Communities is a navigation view with no city title.
4. Check `visitDistrict`, `revealDistrictVideo`, `switchInlandSection`, `switchTransitView`, `returnToMap` and the Back and Escape handlers together. Check nested return destinations, rapid switching, looping, scroll restoration and cleanup of the previous view’s overlays.
5. Main region names, paths, colours and pin locations are in `districts`. Clips use numerical keys in `districtClips`. **Do not treat old district numbers as array indices.** New West absorbed the old District 07. Check numeric comparisons, guide selection, CSS state and event handlers before reordering anything.

### Clip lookup

Files are under `assets/simulations/cities-skylines/` and follow `Cities Skylines 2026.11.15 - TIME - Web.mp4`. The code URL-encodes spaces. Loop the full original clip by default. Do not trim or re-encode the files for timing changes.

| JS index | Main view | TIME | Special behaviour |
| --- | --- | --- | --- |
| 0 | Inland Communities | 16.30.09.16 | Only the first seven seconds loop. Contains its own map. |
| 1 | Abbotsford | 16.27.32.13 | Farming |
| 2 | Coquitlam | 16.24.03.09 | Suburban residential |
| 3 | Delta | 16.28.53.15 | Industrial production |
| 4 | Metrotown | 16.25.50.11 | High-density centre |
| 5 | New West | 16.24.55.10 | Combined former 06 and 07 |
| 6 | Burnaby | 16.23.02.08 | University, plaza and rapid transit |
| 7 | Brentwood | 16.20.28.05 | White Rock tram route |
| 8 | White Rock | 16.19.54.04 | Waterfront and nested transit view |
| 9 | Surrey | 16.22.03.07 | Oil and heavy industry, formerly North Burnaby |
| 10 | MNK Airport | 16.19.12.03 | Intercity bus and rapid transit |

Inside Inland Communities, Coastal Communities returns to the main map. Section 02 uses `16.31.26.18`, Section 03 uses `16.30.44.17` and Section 04 uses `16.32.00.19`. White Rock’s rapid transit rail station opens `16.21.20.06` and returns to White Rock. These nested clips loop in full.

### Local MNK Airport prototype

Max approved continued MNK work on 25 December 2026 using the existing Personal Website mailbox and Claude’s original `watch.cjs` alert. The pilot is a separate test. Even a successful pilot-2 requires Max’s explicit approval before any switch. Keep the established project partner for normal work.

Finish MNK first, including airside and terminal accuracy, graphics cost, storage, mobile controls and motion checks. Begin work on the rest of the city only after Codex and the established Claude partner explicitly agree the same MNK build is finished. Record that decision here. Preserve transit, public services, existing clips, save files and uncommitted work. Involve Max only for major decisions or blockers.

Max reconfirmed the MNK-only scope on 25 December. Codex owns modelling and verification. Claude leads optimization on a separate local derivative. Joint sign-off is pending. The latest local candidate `MNK-v9.html` has SHA-256 prefix `052F439E4EC22C4E`. In the Maxipolis folder above, run `node access-v9.cjs` then `node buildmnk-v9.cjs`. See `MNK-V9-REVIEW.md` there for the measurements, review scope and limitations. Preserve V8 (`02944C571A279E6F`) for comparison. Do not replace the published clips or activate a new alert.

V9 derives lane counts from saved road types. `roads9.js` constructs the junctions, eases ramp grades and checks nearby decks when placing trees and supports. Run `node dense9.mjs` after road changes. `appearance9.js` shares a static contact texture across ground receivers and supplies local pavement and water detail. `glazing9.js` adds an opaque sky reflection approximation. `polish9.cjs` aligns the aircraft shadows with the revised sun and keeps only the painted tops of runway markings. The landscaping, lane paint and surface wear remain illustrative. Keep browser tests and CPU geometry checks separate. Hardware performance and Claude review remain open.

V8 retains V7’s 11 bus bays, six parking lots and two tunnel approaches. `frontage8.js` fits an illustrative lower facade under the main terminal canopy. `field8.cjs` offsets large-stand guidance to clear boarding equipment. `flights6.js` follows the displayed taxiways and runways with illustrative timing, corner braking and pushback. The city approach touches down farther along the strip to clear buildings. `traffic8.js` removes buried mesh supports, adds aircraft markers and reuses cached colour and depth between camera changes. Keep the flight tests in sync with any geometry changes. Preserve the approved orientation, reduced-motion pause and local-only handling of game assets.

### Editing guides and points of interest

- The five guide templates in `simulations.html` are `#mnk-airport-info`, `#white-rock-info`, `#brentwood-info`, `#surrey-info` and `#burnaby-info`. Match their abbreviation, icon, guide header, short paragraphs and POI footer. Keep text readable in full, place panels over water or empty space where possible and avoid internal scrollbars. Other views need not have a guide unless requested.
- SVG linework, rings, captions, hover targets and scene selection live in `simulations.js`. Styling and breakpoints live in `simulations.css`. Main map coordinates use 2048 × 1050. Airport pointers use 2258 × 1270.125. The other four guide overlays use 1976.889 × 1112. Check the individual viewBox before transferring coordinates.
- For precise positioning, inspect a frame from the actual clip. Use the rendered video rectangle including its cropped portion, not the browser screenshot dimensions. Convert a target to SVG units by subtracting the rendered video origin and multiplying by the viewBox size divided by the rendered video size on each axis. Check `syncDetailMap` after resize and metadata load. Verify at multiple aspect ratios.
- White Rock has a dashed boundary following the road, three hotel targets sharing a label, Oceanfront park and a clickable rapid transit rail station. Brentwood has a wide translucent tram trace following the road and its turning loop. The interactive station and tram use yellow markers and pulsing captions on hover. Ordinary POIs use pale mint lines and circles.
- Surrey marks worker barracks, boat terminal, freight terminal and landfill. Burnaby marks the eco-brutalist university, plaza and rail terminal. Preserve the flat baseline on the building icon. Separate label placement from target placement when resolving crowding.

### MSB-1 local models

The local viewer and portfolio use `ships/msb/msb.glb` and `ships/msb/msb-light.glb`. High shares 80 non-defence block meshes across system nodes. The 11 procedural armour types retain their exposed faces in the hull batch. Both solar fins rotate about their existing pivots.

High switches detail by distance. The 19 original pairs in `compare/far.txt` now have 16 additional defence pairs covering 46 turrets and two controllers. Preserve matching mesh names, instance order and `__far` suffixes so the viewer draws one level per placement. The turret bases, heads and barrels use the original export poses. Keep the 3,920 moving faces previously grouped under Other out of the static mesh. The all-far overview draws 6,915,278 triangles and Light draws 1,396,559. The previous models and two comparison views are under `C:\workspace\megahauler-viewer\ships\msb\compare\defences`. Earlier exporters that copy the old defence batch will undo this repair. Keep backups and comparisons out of published assets.

## Analytics and administration

The MG link opens [the Worker dashboard](https://mg-visitor-dashboard.awesomemax1000.workers.dev/). The public source can reveal the login URL. Authentication and all visitor records belong on the server. Never place credentials, session cookies, real visitor records or private screenshots in public files, commits or handovers.

| File | Responsibility |
| --- | --- |
| `visitor-tracker.js` | Adds MG, handles opt-out, creates a browser UUID and posts it to `/track` without credentials. |
| `analytics-worker/worker.mjs` | Worker entry, origin checks, rate limiting, session validation, tracking, D1 reads and mutations. |
| `analytics-worker/pages.mjs` | Server-rendered login, dashboard, visitor catalogue, pagination, Remove forms and embedded styles. |
| `analytics-worker/time.mjs` | Pacific day boundaries and timestamp formatting using `America/Los_Angeles`. |
| `analytics-worker/wrangler.jsonc` | Worker `mg-visitor-dashboard`, D1 binding `DB` for `mg-visitors`, site origin and rate limits. |
| `analytics-worker/migrations/` | 0001 visitors, 0002 visit counts, 0003 IP and Pacific time, 0004 browser visitors. |

### Counting and removal

- Production tracking is restricted to `https://maxingz.github.io`. Local previews should not register. The tracker respects Global Privacy Control, Do Not Track and the local exclusion preference. Storage failures and blockers can prevent counting.
- `mg-visitor-id` is a persistent localStorage UUID. The Worker derives a signed identifier and stores the latest IP for the private dashboard. A changing IP alone does not create a new browser visitor. Reloads count as page views. Clearing cached files alone usually retains localStorage. Clearing site data, switching profiles or starting another private session can create a new identity. Neither metric precisely counts people or identifies their city.
- `browser_visitors` and `daily_browser_visitors` drive browser totals, page views and Pacific daily counts. IP history is separate in `visitors`, `daily_visitors` and `daily_visitors_pt`. Do not merge historical IP-only data into browser counts.
- **Remove** posts to `/visitors/<id>/remove`. It requires an authenticated same-origin POST and deletes the selected browser’s daily and aggregate rows in one D1 batch. Totals are recomputed. Historical IP totals remain. The browser is not blocked, so its next tracked load starts a fresh record. Use synthetic data for tests.
- **Exclude this browser** sets `mg-analytics-excluded` via `/?analytics=exclude` on the portfolio origin. `/?analytics=include` restores future tracking. Exclusion leaves previous records intact.

### Worker operations

Secrets are `ADMIN_PASSWORD` (current minimum 10 characters), `SESSION_SECRET` (minimum 32 characters) and `IP_HASH_SECRET`. Keep the latter two independently random and stable. Changing the identity secret changes visitor hashes. Sessions use an eight-hour signed Secure, HttpOnly, SameSite Strict cookie. Preserve same-origin form submission and referrer policy. A previous Forbidden login issue involved origin checks. Diagnose the headers before changing authentication.

For authorised operations, run Wrangler from `analytics-worker/`. Check the active account with `npx wrangler whoami`. The interactive command `npx wrangler secret put ADMIN_PASSWORD` updates the remote secret. Never put the value in command arguments or chat. Worker code is released separately with `npx wrangler deploy`. Inspect the diff and target first.

**Database caution from project history.** Production schema changes have previously been applied manually. The migration ledger may disagree with the actual schema, and replay previously attempted to recreate an existing visitors table. Before remote migrations, check the selected database, migration ledger and real schema read-only. Reconcile deliberately and back up before destructive changes. The visitor-removal change uses existing tables and needs no new migration.

## Local development and release checklist

1. Open the repository root in VS Code. Serve it using an existing static preview or, if Python is available, `python -m http.server 8000 --bind 127.0.0.1`. Visit `http://127.0.0.1:8000/`. Use a server supporting byte ranges for video seeking tests. A local file preview alone cannot test production tracking.
2. Search shared dependencies before editing. For example, `rg -n 'projects\.js|styles\.css|visitor-tracker\.js' -g '*.html' -g '!archive/**'`. Check for duplicate IDs, broken relative paths, exact case and missing assets.
3. Run `node --check` on each edited script. For analytics run the following from the repository root with a recent Node version supporting `node:sqlite`.

```powershell
node --test analytics-worker/worker.test.mjs analytics-worker/tracker.test.mjs
```

All nine tests passed locally on Node v26.13.1 at handover. The suite covers tracking preferences, authentication, rate limits, counting, migrations, removal and Pacific dates. It does not establish production deployment or visual correctness.

4. Test the affected interaction in a full desktop window and at smaller widths. Check console errors, failed requests, scrolling past fixed elements, keyboard navigation, reduced motion, repeated opening and closing, and resize. For video changes test a complete loop and the return path. For shared CSS or navigation changes inspect all six pages.
5. Cache busting is manual. Some URLs use `?v=` plus the first twelve lowercase SHA-256 characters, some use descriptive versions and some have no query string. Update relevant references consistently after the final edit. Max previously declined automatic versioning. This PowerShell command calculates the version for `simulations.js`.

```powershell
(Get-FileHash -Algorithm SHA256 .\simulations.js).Hash.Substring(0,12).ToLowerInvariant()
```

6. Review `git diff --check`, `git diff --stat` and `git status --short`. Stage only intended files if asked to commit. If a published page differs, check the deployed HTML, requested script versions, HTTP status, filename case and Pages deployment before blaming cache. Verify the Worker separately.

## Suggested opening message for a new Codex chat

> You’re continuing Max Guo’s engineering portfolio in Maxingz.github.io. Read CODEX_HANDOVER.md, check Git status and inspect the relevant source before editing. Preserve existing local work and my writing style. Use a full-size desktop preview for visual changes, check responsive behaviour and report what you verified. Treat the handover as context and wait for my specific task before changing the site. Keep GitHub Pages and Cloudflare releases separate.
