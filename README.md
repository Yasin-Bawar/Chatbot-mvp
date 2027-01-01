# چراغ (Cheragh) — معلم هوشمند برای همه شاگردان افغانستان

**Cheragh** (چراغ, "lamp": the same word in Dari and Pashto) is a Dari AI teacher for school students all over Afghanistan, built with Next.js and the official Anthropic SDK (Claude). Teachers upload school-book PDFs in the **Library**; Cheragh extracts the full text, stores it as memory, and teaches from the books with page citations.

<p align="center">
  <img src="docs/screenshots/home.jpg" alt="Home screen" width="760" />
</p>

<p align="center">
  <img src="docs/screenshots/lesson.jpg" alt="A 3D teacher pointing at the board in a live voice lesson" width="760" />
</p>

<p align="center">
  <img src="docs/screenshots/board.jpg" alt="Teacher's board solving an equation step by step" width="620" />
</p>

<p align="center">
  <img src="docs/screenshots/globe.jpg" alt="3D Earth (NASA satellite photo) showing Afghanistan, its neighbours, rivers and the Silk Road" width="620" />
</p>

<p align="center">
  <img src="docs/screenshots/science.jpg" alt="3D water molecule, projectile experiment and states of matter on a phone" width="760" />
</p>

<p align="center">
  <img src="docs/screenshots/body.jpg" alt="Real 3D human body: the heart and blood vessels with Dari labels and an explanation card" width="620" />
</p>

## امکانات / Features

**گفتگو (Chat)**
- Fully right-to-left Farsi UI with the Vazirmatn font, designed mobile-first for phones.
- Teacher personality: patient, encouraging, uses Afghan school words (مکتب، صنف، شاگرد) and everyday Afghan examples, explains step by step, and ends with a check question. Answers in Pashto or English when the student writes in them.
- Answers stream in smoothly with animations. Markdown is rendered as clean UI, never raw `**`:
  - bold words become highlights;
  - headings get accent bars and steps get numbered badges;
  - tips become 💡 callout cards and tables become styled cards;
  - math is typeset with KaTeX;
  - code blocks have a copy button.
- **Teacher's board** (تخته): for math, physics and chemistry problems, Cheragh solves the problem on a chalkboard inside the chat, step by step, like a teacher in class.
  - Equations are written line by line with a moving piece of chalk, and short Dari notes explain each step.
  - Function graphs and geometry or physics sketches (triangles, angles, circles, force arrows) are drawn stroke by stroke.
  - The final answer is boxed.
  - A new board **opens full screen by itself** and is written slowly, step by step. A big control bar suits phones: play/pause, previous/next, replay, show all, and a **speed** button (آهسته / عادی / تیز, remembered on the device).
  - In the chat, the board stays as a compact card: tap it to open full screen again. Answers opened from history show complete and can be replayed.
  - Keyboard in full screen: Space play/pause, ← next, → previous, Esc close.
- **Duolingo-style exams** (آزمونک): Cheragh's quiz appears as an exam card in the chat; it opens full screen when the student presses «شروع آزمون» (never by itself).
  - One question at a time, with a progress bar, a 🔥 streak, big 3D answer buttons, «بررسی» (check) and «نمی‌دانم» (I don't know), and a green/red feedback sheet with the explanation. There are small sounds (they can be muted) and confetti.
  - The results screen shows the score, time and best streak, with «تمرین اشتباهات» (practice mistakes) and «دوباره» (retry).
  - **«برگشت به چراغ و فرستادن نتیجه»** returns to the chat and sends the result as a card; Cheragh then explains each mistake. Quiz mode switches off so it explains instead of quizzing again.
  - Keyboard: 1–4 choose, Enter checks/continues, Esc exits.
- **Interactive visuals** that open full screen by themselves once, for a new answer, and stay as a small card in the chat. They are kept calm and simple: one colour per subject (geography teal, chemistry green, physics blue, math indigo; space is dark), light textbook-style pages, and very little text.
  - **3D Earth** (```` ```globe ````) for geography and history: a real NASA satellite photo with mountain relief (the Hindu Kush stands out), country borders, rivers with Dari names (آمو دریا، هلمند، هریرود…), highlighted countries, cities, and routes such as the Silk Road. One button switches to a clean political map. Tap a country to see its Dari name. **Countries mode** (the flag button, or `"countries": true`) names every country with its flag; bigger countries show first and smaller ones appear as you zoom in. Tap a country, or search for one by Dari or English name, to outline it and see a card with its flag. Drag to turn and pinch to zoom. All map data and images are bundled (under 1 MB compressed) and load only when the globe opens.
  - **3D molecules** (```` ```molecule ````): ball-and-stick models with single, double and triple bonds and a Dari legend of the elements. There are 13 built-in molecules (water, CO₂, methane, ammonia, ethanol, benzene, a salt crystal…). Any other molecule is laid out with a small VSEPR model, so water is bent, ammonia is a pyramid and benzene is flat.
  - **Physics experiments** (```` ```sim ````) with sliders and live formulas: projectile motion (earlier throws stay as faint trails to compare), pendulum, inclined plane with force arrows, an electric circuit with moving electrons and a glowing bulb, waves, **free fall** (a ball and a feather, with or without air), a **spring** with a live position–time graph, **collisions** of two carts (bouncing or sticking, momentum kept), a **convex lens** ray diagram (real and virtual images) and **refraction** of light with total internal reflection. Gravity can be switched between Earth, Moon and Jupiter.
  - **Chemistry experiments** (```` ```sim ````): the **Bohr atom** for elements 1–20 (protons, neutrons, electron shells), a **chemical reaction** where the atoms of a balanced equation break apart and form the products (with a check that both sides have the same atoms), a **pH scale** with indicator colours, H⁺/OH⁻ ions and everyday examples, and the **gas laws** with a piston, moving particles and a pressure gauge.
  - **States of matter** (```` ```sim ```` with `"type": "states"`): particles in a jar change from a vibrating solid to a sliding liquid to a fast gas as the temperature slider passes the melting and boiling points.
  - **Math** (```` ```sim ````): cube, box, cylinder, cone, pyramid and sphere with live volume and surface, which **open flat** to show where the formula comes from; **graphs** of any formula with sliders for its letters (`"fn": "a*x^2 + b*x + c"`, read by a small parser, never run as code); fractions, the circle and π, Pythagoras, and sine and cosine from the unit circle.
  - **Space**: the eight planets, day and night in Kabul and New York, the four seasons with the Solar Hijri date, the phases of the moon, and solar and lunar eclipses.
  - **Cells and plants**: an animal and a plant cell with 12 named parts, photosynthesis (the scarcest of light, CO₂ and water sets the speed), and a flower that opens and is pollinated by a bee.
  - **The Earth**: water cycle, volcano (runny or thick lava), earthquake (magnitude, depth, P and S waves), layers of the Earth, and climate zones.
  - In these, every part has a name: tap it for a short explanation, or the AI points at it (`"point": ["nucleus"]`). «نام‌ها» hides the names for practice. Sizes in space and below the ground are not to scale, and temperatures and shaking are simple school-level estimates.
- **Room to read:** answers use the full width; the top bars slide away while scrolling down and come back when scrolling up; and the message box is a single line until it is tapped.
- Chips under the input box (shown when it is tapped): 📎 attach a photo or PDF (photos are compressed for slow internet), 💡 تفکر عمیق (deeper thinking), 📝 آزمونک (quiz mode), 🌐 جستجوی وب (web search). Small coloured dots show which modes are on.
- A model picker (چراغ پیشرفته = Claude Sonnet 4.6, چراغ سبک = Claude Haiku 5.5) and a book picker that limits answers to chosen books.
- Claude-style features:
  - stop, regenerate, and edit-and-resend;
  - copy and 👍/👎 on answers;
  - a collapsible "thinking" panel and live tool-status chips;
  - source chips that open the exact book page;
  - automatic chat titles;
  - chat history grouped by date, with search (Ctrl+K), rename and delete.
- Chats are saved in the browser (IndexedDB), so no accounts are needed.

**کتابخانه (Library)**
- **Bulk upload:** drop or select one PDF or many (e.g. all grade 11 books at once, up to 30). The subject and grade are guessed from each file name (e.g. «فزیک صنف یازدهم.pdf», `riazi-11.pdf`). A «صنف همه کتاب‌ها» picker presets the grade (remembered on the device), and every row can be corrected before starting.
- **Reading happens on the server, in the background.** The browser only uploads each PDF (one after another, with a percentage). After that the page can be closed: the server keeps reading the books and they are «آماده» next time the Library is opened.
- **Hybrid extraction**: the server reads the text layer for free. Each page is checked for problems that are common in Farsi PDFs: scanned pages, broken font encodings, and text stored backwards (visual order). Only those pages are sent to Claude, which reads them as PDF pages. An option can make Claude read every page.
- Live progress, resume for books with unread pages, a page-by-page text preview (with «خواندن دوباره این صفحه با هوش مصنوعی» to re-read one page), "ask about this book", and delete.
- Search runs on Postgres with Farsi-aware normalization and stemming. Claude searches the books through the tools `search_books` and `read_book_pages` and cites pages.

### «معلم‌ها»: voice lessons with a 3D teacher

The «معلم‌ها» page (`/teachers`) has **گفتگو با چراغ** (every subject) and one teacher each for math, physics (with space), chemistry, biology, geography, history, English and Dari (Pashto shows «به زودی»). It is a live private lesson in a small classroom:

- **A 3D teacher** stands beside the board. The student picks one of five invented people (`lib/cast.ts`), each in its own style (`components/teachers/humans.ts`: soft cartoon, comic book, toy figure, folded paper, natural). The older lamp-robot (`character.ts`) is hidden for now. All are built in code with nothing to download, and move the same way (`rig.ts`): the mouth follows the real loudness of the voice, and they listen with a hand to the ear, think, point at the board with a stick while something is written, and celebrate a good answer.
- **3D visuals on the stage:** the teacher can replace the board with a globe, molecule, experiment or the 3D body (`@show globe {json}`), which the student can turn and try.
- **The teacher controls the stage:** `@change {json}` changes the visual while the teacher talks (the year of a map, an army's arrow, a slider, an organ), at the moment its sentence is spoken. With `"ask": true` the student's tap or slider is their answer. What the student does on a visual goes to the teacher with their next message. In the chat, `"steps"` do the same with next, back and play (`lib/visuals/change.ts`, `lib/visuals/acts.ts`).
- **Maps of the past:** 47 empires and states (هخامنشیان to the Durrani Empire, the Emirate of Afghanistan, and world empires) have their real borders for each period, with a year slider. The teacher can also draw its own areas, arrows and dated pins, and show the 34 provinces. The Afghanistan–Pakistan line is dashed and named «خط دیورند». Old borders are always approximate, and the map says so.
- Three topics per teacher start a lesson with one tap.
- With no Persian voice on the device, sentences appear one by one at reading speed.
- The student talks (or types); the teacher answers **aloud**, sentence by sentence as the answer streams, and **writes on the chalkboard** at the same time (title, math lines with notes, graphs, the boxed answer).
- The student can **interrupt**: when they make a sound the teacher speaks softly, at the first real words the teacher pauses, and when the sentence is complete the teacher answers it. If it was only a noise, or the teacher's own voice coming back through the microphone, the teacher goes on from the same place.
- A student who stops in the middle of a sentence («می‌خواهم بدانم که…») gets more time; after a complete question the answer starts at once. Two halves of one question become one question.
- The teacher teaches step by step and asks the student to try the next step, instead of solving everything at once.
- Lessons use Claude Sonnet 5.6 at low effort, told to answer at once (`lib/server/voice-ai.ts`): about half a US cent per answer. `VOICE_MODEL=light` in Vercel switches to Claude Haiku 5.5, which is much cheaper but makes more mistakes. Usage is recorded as `voice`. There is no spending limit in the app for lessons, so set one in the Anthropic console.

Voice (in this order of preference):

1. **ElevenLabs (recommended).** One key, `ELEVENLABS_API_KEY`, gives speaking and listening. The key never leaves the server.
   - **Speaking:** `eleven_v4_turbo` (voices "Sarah" and, for the men, "George"; change with `ELEVENLABS_VOICE_ID`, `ELEVENLABS_VOICE_ID_MAN` and `ELEVENLABS_MODEL`). `/api/speech/tts` sends each sentence on while it is still being made, so the first sound comes early. Sentences are made one after another, because small ElevenLabs plans allow only two voices at the same time.
   - **Listening:** ElevenLabs **Scribe v3 Live** (`lib/voice/scribe.ts`). The browser gets a one-time pass from `/api/speech/listen` and sends the sound straight to ElevenLabs while the student talks. The last half second is always kept, so the first word is complete (`mic.ts`), and the listener gets up to 50 names and school words of the lesson (`terms.ts`; only special words, because an everyday word there is then heard everywhere). Persian is the main language; Pashto and English are understood too.
   - **If live listening fails,** the recording of the sentence goes to `/api/speech/stt`: Groq Whisper if `GROQ_API_KEY` is set, otherwise Scribe. `VOICE_LISTEN=record` always uses recordings, `VOICE_LISTEN=browser` the browser's own listener.
   - ElevenLabs' free plan has 10,000 credits a month: a few short lessons. **When the credits are used up,** the lesson goes on with the browser's own listening (Chrome, Edge) and the device's Persian voice if it has one (Edge), and a label says why. `/api/speech/check` shows how many credits are left.
2. **Microsoft Azure Speech**, with `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` (natural Persian voice `fa-IR-DilaraNeural`; free tier 500,000 characters and 5 hours a month).
3. **The browser's own speech** (no keys): listening works in Chrome and Edge, and a Persian voice is built into Microsoft Edge. If the browser has no Persian voice, the answers are shown as text; if it cannot listen, the student types.

If the voice does not work, open `/api/speech/check` on your site: it tries the voice and the listening once and shows ElevenLabs' or Groq's own error (for example a key without the "Text to Speech" / "Speech to Text" permission, a voice that is not in "My Voices", or no credits left). The lesson page shows the same reason under the captions. If a model is rejected, the app tries the next one (`eleven_v4_turbo`, `eleven_v3`, then `eleven_multilingual_v2`; `scribe_v3`, then `scribe_v2`).

The board: the teacher writes `@board {json}` lines (the chat board's JSON). The reader also accepts the other forms models produce (```board fences, bare JSON lines, `@board:`), and math the teacher only said out loud is put on the board anyway.

Code: `lib/teachers.ts` (teachers), `lib/prompts/voice-teacher.ts` (how the teacher talks and writes), `app/api/teacher/route.ts` (one streamed turn), `lib/voice/stream.ts` (splits speech from board lines), `lib/voice/engines.ts` (browser and Azure speech), `lib/voice/server-engine.ts` and `lib/server/voice.ts` (ElevenLabs and Groq), `lib/voice/scribe.ts` (live listening), `lib/voice/turn.ts` (when the student starts and stops), `lib/voice/mouth.ts` (lip sync), `components/teachers/VoiceLesson.tsx` (the lesson), `components/teachers/TeacherAvatar.tsx` (the 3D canvas).

### Name

The name, its Latin form and the tagline are in `lib/brand.ts`; changing them there renames the whole app.

### Password

The whole site needs a login at `/login`. There are no roles: **everyone is a student** and uses the username `student`. Set `STUDENT_PASSWORD` in Vercel (the one in `lib/auth.ts` is only a fallback, and public). There is no daily limit while testing; `STUDENT_DAILY_LIMIT=20` gives each device that logs in 20 AI questions a day (chat and voice together, counted from midnight Kabul time). Students can use the library's books in a chat, but cannot open the library page or change books.

To add books, set `ADMIN_PASSWORD` in Vercel and log in as `admin`; without it that login does not exist.

A login lasts 30 days (an HTTP-only cookie signed with HMAC; set `AUTH_SECRET` to a long random value). Changing a password logs its users out. `proxy.ts` sends pages to `/login` and answers API calls with 401, but leaves open the login itself, the background book worker and Vercel Blob's signed upload callbacks (the upload route itself only gives upload permission to the admin). The daily count is stored in the database (`user_questions`).

### «نمایش‌ها»: every visual in one place

The «نمایش‌ها» page (`/visuals`, in the side menu) lists every 3D visual and experiment by subject (math, space, geography, history, physics, chemistry, biology), with search and subject tabs: 47 historical maps, 5 globes (the Earth, countries of the world with flags, Afghanistan and its neighbours, the Silk Road), 43 live experiments and models, 13 molecules and the human body with its 8 systems. «قدم به قدم» are 18 short stories that change at every step, such as the Durrani Empire, the seasons, or how an earthquake happens (`lib/visuals/stories.ts`). They open full screen right away, without asking Cheragh, so they use no AI credit. The list is in `lib/visuals/gallery.ts`.

### Interactive human body for biology

Cheragh can include an `anatomy` block in biology answers. It opens a **real 3D human body**: [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/), an adult male body built from medical scans by DBCLS (Japan). Students rotate and zoom, switch between eight body systems (digestive, breathing, blood, nerves, urinary, skeleton, muscles, skin), and tap any of 27 organs and bone groups to read a short Dari explanation and an understanding question. The organs Cheragh points out keep their colour, glow softly and get Dari labels; the rest of the body turns see-through, and the camera flies to them. A button makes the heart beat and the lungs breathe.

Try: «بدن انسان را سه‌بعدی نشان بده و کار قلب را توضیح بده.»

````markdown
```anatomy
{"title": "قلب و دوران خون", "system": "circulatory", "highlight": ["heart", "arteries", "veins"], "note": "روی قلب و رگ‌ها بزنید."}
```
````

- Systems: `digestive`, `respiratory`, `circulatory`, `nervous`, `urinary`, `skeleton`, `muscular`, `skin` (leave it out for the whole body). Organ keys, Dari names, explanations and questions are in `lib/visuals/anatomy.ts`. Older blocks with `"focus"`, `"all"` or `"skeletal"` still work.
- The model is one 1.6 MB file (`public/models/human-body.glb`), downloaded only when a body visual is opened and then reused. It is made by `scripts/build-body-model.mjs`, which merges about 870 BodyParts3D parts into 27 meshes, simplifies them to about 480,000 triangles and compresses them (meshopt).
- It shows organs, bones, muscles and the main blood vessels, not cells, alveoli or nerves; vessel colours are symbolic.
- Made for school: the body wears plain shorts. The build script removes the skin between the waist and the thighs (so genital anatomy is not in the file at all), puts a smooth garment there instead, and leaves out the pelvic-floor muscles.

## How it works

```
Browser                          Server (Next.js route handlers)                         Claude
───────                          ───────────────────────────────                         ──────
upload PDF ──▶ Vercel Blob (or PUT /api/books/:id/file → ./.data/uploads)
POST /api/books/:id/start ──▶ /api/worker ─ after() ─▶ text layer (unpdf) ─ quality check ─▶ Postgres
                                   ▲                    bad pages → 2-page PDF (pdf-lib) ──▶ reads the pages
                                   └── starts the next run itself while work remains
chat input ──────────────────▶ POST /api/chat (NDJSON stream) ◀─────────────────────▶ teacher + book tools
```

- `app/api/chat/route.ts` runs a streaming tool-use loop (`client.beta.messages.stream`) with adaptive thinking and prompt caching, then streams events to the browser. Chat and titles have no app-level spending cap; estimated costs are still recorded (`lib/server/budget.ts`, `lib/server/pricing.ts`). Only AI book reading checks a spending limit.
- `lib/prompts/teacher.ts` holds the teacher persona and the formatting rules the UI relies on.
- `lib/pdf/quality.ts` holds the page-quality heuristics; `lib/persian.ts` handles Farsi normalization and tokenization.
- The board is a ```` ```board ```` block in Claude's answer with one JSON object per line (`title`, `step`, `math`, `text`, `graph`, `draw`, `answer`), so steps appear while the answer streams. `lib/board/parse.ts` parses it, tolerating LaTeX backslashes the model forgot to escape. `lib/board/expr.ts` is a small safe expression compiler for graphs (no `eval`), and `components/board/` renders the chalkboard.
- **Background worker** (`lib/server/worker.ts`, `app/api/worker/route.ts`):
  - Each run answers at once and works inside Next.js `after()` for about 200 seconds, within the route's 300-second limit.
  - It saves its progress in the `books` table (phase, pages checked, pages left for Claude) and then calls `/api/worker` again, so a book of any size is finished in steps.
  - A lease (`lease_until`, claimed with `FOR UPDATE SKIP LOCKED`) makes sure two runs never read the same book; at most 2 books are read at once.
  - Opening the Library restarts a run that was cut off, and a daily cron in `vercel.json` is the last safety net.
- Large PDFs go straight from the browser to Vercel Blob, because Vercel functions accept at most a 4.5 MB request body.
- Visuals are ```` ```globe ````, ```` ```molecule ````, ```` ```sim ```` and ```` ```anatomy ```` blocks with one JSON object each (`lib/visuals/parse.ts`). The molecule layout, physics formulas and chemistry (formula parser, equation balance, Bohr shells, pH, gas law) are pure functions (`lib/visuals/molecules.ts`, `lib/visuals/physics.ts`, `lib/visuals/chemistry.ts`), and so is the science of the newer ones (`space.ts`, `shapes.ts`, `nature.ts`; sliders in `explore.ts`, part names in `parts.ts`, what the AI is told in `lib/prompts/sim-guide.ts`). three.js, the map, the Earth photo and the body model load only when a visual is opened.

## اجرا روی کمپیوتر / Run locally

Requires Node.js 20 or newer.

```bash
npm install
cp .env.example .env.local     # put your ANTHROPIC_API_KEY in it
npm run dev
```

Open http://localhost:3000. Without `DATABASE_URL`, books are stored in an embedded database in `./.data`, and uploaded PDFs in `./.data/uploads`.

To try the UI without an API key, set `MOCK_AI=1` in `.env.local`. Demo answers depend on the question:
- an equation, Newton's second law or a right triangle shows the board;
- «همسایه‌های افغانستان» shows the 3D Earth;
- «شکل مولکول آب» shows a molecule;
- «حرکت پرتابی», «رقاصک», «سطح مایل»، «مدار», «موج», «سقوط آزاد», «فنر», «تصادم», «عدسیه» or «انکسار نور» shows a physics experiment;
- «ساختمان اتوم», «تعامل کیمیاوی», «تیزاب و قلوی» or «قانون گاز» shows a chemistry experiment; «ذوب و جوش آب» shows the states of matter;
- «قلب» or «سیستم هاضمه» shows the 3D human body.

## نشر روی Vercel / Deploy on Vercel

1. Push this repository to GitHub and import it in Vercel.
2. In the project, open **Storage** and add a **Neon Postgres** database. In the **Connect a Project** dialog:
   - **Environments:** Production and Preview (add Development only if you want the same database locally).
   - **Create database branch for deployment:** leave both unchecked, so every deployment uses the same books.
   - **Custom Prefix:** type `DATABASE`, so the variable is `DATABASE_URL`. The app also accepts `STORAGE_URL` if you keep the default.
   - **Sensitive:** leave on, then click **Connect**.
3. Add a **Blob** store with **public** access and connect it to the project. Both kinds of connection work: a read-write token (`BLOB_READ_WRITE_TOKEN`) or the newer keyless one (`BLOB_STORE_ID` + `BLOB_WEBHOOK_PUBLIC_KEY`, uploads through presigned URLs), also with a custom prefix. It is **required**: the server reads the books from there in the background. Without it, the Library shows a setup notice.
4. In **Settings → Environment Variables**, add `ANTHROPIC_API_KEY`.
5. **Redeploy** (Deployments → … → Redeploy): new variables only apply to new deployments. Tables are created automatically on the first request.
6. Check: `https://<your-site>/api/books` should return `"configured":true`.

The chat and worker routes can run for up to 300 seconds, the Hobby plan limit. `vercel.json` adds a daily cron that calls `/api/worker`.

Optional variables:
- `VERCEL_AUTOMATION_BYPASS_SECRET` lets the worker call itself on preview deployments that have Vercel Authentication on.
- `AI_BOOK_READING=1` permits Claude to read scanned or broken book pages only when `AI_BOOK_BUDGET_USD` is also positive and has remaining allowance. Otherwise only free text inside the PDF is saved and scanned pages are skipped (the book card says how many).
- `AI_BOOK_BUDGET_USD` is the cumulative spending cap for **books only**, in US dollars (default `0` = paid book reading paused). Missing, negative or invalid values also pause it. Existing book spending counts toward the cap; chat and title spending does not. The old `AI_BUDGET_USD` setting is ignored.
- `OCR_MODEL` sets the model that reads scanned pages (default `claude-sonnet-4-6`).
- `WORKER_BUDGET_MS` sets the length of one worker run (default 200000).

## Costs and notes

- **Models:** the most capable model the app uses is **Claude Sonnet 4.6** (`claude-sonnet-4-6`, $3 / $15 per million input / output tokens), the default for chat and book reading. Students can switch to **Claude Haiku 5.5** (`claude-haiku-5-5`, $0.10 / $0.50) in the model picker; chat titles always use Haiku 5.5. The server accepts no other model.
- **Books paused; chat uncapped:** `AI_BOOK_BUDGET_USD` defaults to `$0`, so background book reading, forced AI reading and manual page rereads cannot spend Claude credits, even if `AI_BOOK_READING=1` was already set. Existing saved books remain usable in chat, and free PDF text extraction continues. Chat and titles use the available Anthropic API balance without an app-level cap. Usage history is preserved; no database reset is needed. `/api/usage` reports total spending with `budgetUsd: null` and `remainingUsd: null`, plus a separate `books` object with its cap, spending and remaining allowance. To resume paid book reading later, set `AI_BOOK_READING=1` and a positive `AI_BOOK_BUDGET_USD` above the accumulated book spending, then redeploy. For a positive cap, estimates and in-flight requests can exceed it slightly; Anthropic's own account limits still apply.
- Rough costs on Sonnet 4.6: a chat answer is about 1–5 US cents (more with web search or long book quotes); a scanned page read by AI is about 1–2 cents. Pages that extract cleanly cost nothing. `OCR_MODEL=claude-haiku-5-5` makes book reading much cheaper.
- Book reading continues on the server after the page is closed. Keep the page open only until the upload bar finishes. If some pages could not be read (for example, the API was busy), «ادامه پردازش» on the book card tries them again.
- Anyone who can open the site can upload and delete books. Add authentication before a public launch.

## Credits

- 3D human body: [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/), © The Database Center for Life Science (DBCLS), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted: parts merged into organ groups, simplified and compressed (see `public/models/ATTRIBUTION.md`).
- Earth photo and relief: NASA Blue Marble and elevation imagery (public domain), via the [webgl-earth](https://github.com/turban/webgl-earth) project.
- Old borders of empires: [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria), Seshat Global History Databank, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted: 47 states, a few maps each, simplified and rounded (`scripts/build-history.mjs`).
- Provinces of Afghanistan: Natural Earth 1:10m (public domain).
- Country borders and rivers: [Natural Earth](https://www.naturalearthdata.com/) (public domain), through `world-atlas`.
- Flags: [flag-icons](https://github.com/lipis/flag-icons) (MIT), packed into one 110 KB image by `scripts/build-countries.mjs`; Persian country names from [i18n-iso-countries](https://github.com/michaelwittig/node-i18n-iso-countries) (MIT), with Afghan school spellings for the common ones.

## Development

```bash
npm run test        # unit tests (vitest): Farsi text, PDF page checks, search, board, quiz, background worker, molecule shapes, physics and chemistry formulas, visual specs, the body model
npm run lint
npm run typecheck
npm run build
```
