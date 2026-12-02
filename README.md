# Offload

Move Google Drive files to your other Google account, and free up storage on the first one.

Live at **https://www.offloadapp.space** (the bare `offloadapp.space` redirects there). The connector is at `https://www.offloadapp.space/mcp`.

Pick whole folders, your largest files, or photos and videos, and hand them over in bulk. Photos that live in Google Photos can be copied across too, auto-balancing keeps your main account under a limit you set by handing new files to the others, Duplicates finds files stored more than once (in one account or across all of them) and trashes the extra copies, and Gmail cleanup finds emails in bulk and moves them to Trash. You sign in with all your accounts (up to five), so the receiving account accepts each transfer straight away. The app runs in the browser at `/app` and talks to Google directly; there's no database. It also works from chat, as a Claude connector.

## What's here

| Path | What it is |
| --- | --- |
| `app/`, `components/`, `lib/` | The site (Next.js), deployed on Vercel. Landing page, blog (posts live in `lib/posts.ts`), privacy page, SEO metadata, sitemap, robots and manifest. |
| `app/app`, `components/app`, `lib/drive/`, `lib/gmail/`, `lib/photos/`, `app/api/photos/` | The Offload web app at `/app`: Drive, Gmail cleanup and Google Photos, running in the browser, plus the photo relay. `lib/drive/engine.ts` is shared with the connector. |
| `app/mcp`, `app/oauth`, `app/.well-known`, `lib/mcp/` | The MCP connector, so people can move files by asking Claude, ChatGPT or any app that supports remote MCP connectors. Runs on the same Vercel deployment. |
| `app/api/telegram`, `app/telegram`, `lib/telegram/` | The Telegram bot: plain commands for storage, finding and moving files. |
| `app/llms.txt`, `app/llms-full.txt`, `lib/llms.ts` | `/llms.txt` and `/llms-full.txt`: Markdown summaries of the site for ChatGPT, Claude, Perplexity and other AI search. Built from the posts and FAQs, so new posts appear automatically. |
| `brand/` | Logo, profile picture and banners for LinkedIn, X and link previews. |
| `public/google0aa1b7412de3fcf6.html` | Google Search Console ownership verification. Keep it, or the site loses verification. |

## Running it

```bash
npm install
npm run dev     # http://localhost:3000
npm run build
```

Environment variables:

| Variable | Purpose |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | The Google OAuth client the web app and the Claude connector sign in with (the secret is only used by the connector). |
| `MCP_TOKEN_SECRET` | Seals the connector's tokens. See Offload in AI apps below. |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_DATA_DIR` | The Telegram bot. See Offload in Telegram below. |
| `CRON_SECRET` | Lets the scheduler call the Telegram bot's daily auto-balance check (`/api/telegram/balance`). See Auto-balancing below. |

The site's public address (canonical links, the sitemap, share previews, `llms.txt` and the connector address) is fixed at `https://www.offloadapp.space` in `lib/site.ts` and `scripts/indexnow.mjs`, so no environment variable can point search engines at a different host.

## The web app: `/app`

It runs in the browser: Google Identity Services gives it a short-lived token for each account you sign in with (up to 5), and the page talks to Google's APIs directly. Tokens are kept in the browser's localStorage, so reloads, new tabs and later visits stay signed in (open tabs share fresh tokens); after about an hour each account needs one click on Continue, and Sign out removes it. Tokens never reach this site's server. Because every account is signed in, a transfer is requested by the sender and accepted by the receiver in one step.

- **Tabs:** Folders (browse My Drive, sizes added up in the background), Large files, Photos & videos (thumbnails), Duplicates (below), and Waiting to accept (transfers started from Drive itself, accepted in one click).
- **Shared engine:** `lib/drive/engine.ts` is the same code the Claude connector uses. `lib/drive/api.ts` is the Drive caller; the browser plugs in its tokens via `lib/drive/browserAuth.ts`, the server via `lib/mcp/google.ts`.
- **Speed:** a transfer runs eight handovers at once from one queue, with one worker reading the next page of a folder while the others move files; Google's per-account write limits are the ceiling, and the drive caller backs off when Google says to. The progress window shows a bar, files per second and time left once folder sizes are known.
- **Expired sign-ins:** tokens last about an hour. If one runs out mid-job, the job pauses and a banner asks for one click on Continue (Google's window may only open on a click), then it carries on.
- **Duplicates** (`lib/drive/dupes.ts`, `components/app/DupesTab.tsx`): finds files stored more than once, within one account and across every signed-in account, by Drive's `md5Checksum` plus size, whatever they're called (Google Docs, Sheets and Slides have no checksum and are left out; only files an account owns are looked at). Each account is listed biggest first (`orderBy=quotaBytesUsed desc`, 1,000 a page, all accounts at once), so the sets that free the most turn up first; a set is shown only once every account has listed past its size, so nothing shown changes later, and a scan that's stopped is still complete for every file above a known size. Offload suggests the copy to keep in each set (a copy shared with other people first, then the account with the most free space, then the oldest); the person can pick another copy or untick a set. The rest go to Drive's Trash (`trashed: true`, never deleted for good), and only after checking, right then, that the kept copy is still there and not in the Trash with the same checksum, and that each copy being removed hasn't changed since the scan. The space frees once the Trash is emptied (Drive does it after 30 days); the Done window links each account's Trash.
- **Auto-balancing** (`lib/drive/balance.ts`, `components/app/Balance.tsx`): Settings in the header. The person opts in and picks what to keep the main account (the first one signed in) under (default 80%), how full the other accounts may get (default 90%), which files may move (new files only, i.e. created after it was switched on, biggest first; or any file, least recently modified first), photos and videos only or all files, and a minimum size. Mode **Ask me first** shows a banner with Review / Not now; **Move automatically** moves and reports. See Auto-balancing below.
- **Gmail cleanup** (`lib/gmail/engine.ts`): quick filters (Promotions, Social, Updates, bigger than 10 MB, has attachments, older than a year) plus "Has the words", "Subject contains" and "From", a live count and the newest 20 matches, a two-click confirm, and trashing in slices that never go past the confirmed number and skip conversations already handled. It asks for Gmail permission only when the tab is opened, per account, with the narrower `gmail.modify` scope (search and Trash; it can't delete for good), and reads only the subject, sender and date of the matches it shows.
- **Google Photos** (`lib/photos/`): Google Photos has no ownership transfer, so it copies. The source account picks in Google's own picker (`photospicker.mediaitems.readonly`), each item is copied in 16 MB pieces into the receiving account's Google Photos (`photoslibrary.appendonly`), and they're gathered in an album "Copied from <email>"; originals stay put. Picking, the album and `batchCreate` run in the browser. The bytes go through `/api/photos/copy` (`lib/photos/relay.ts`), because browsers can't read the `Content-Range` and `X-Goog-Upload-URL` headers piece-by-piece copying needs: each call downloads one piece from the source and hands it to the receiver's resumable upload, stores nothing, only talks to `*.googleusercontent.com` and `photoslibrary.googleapis.com`, and refuses calls from other sites. Expired download links and sign-ins are refreshed once and retried; a file Google won't send in pieces can be copied up to 100 MB. That traffic counts towards the Vercel project's data transfer.

- **Sort picked Google Photos by person** (`components/app/PhotoTagger.tsx`, `lib/photos/tagSort.ts`): after picking in the Google Photos tab, Sort by people opens a grid of the picked items. The person adds people, chooses one, and taps every photo they're in (shift-click tags a run; filters for all / not tagged / one person; a photo can have several people). Offload doesn't look at faces here, because Google's Photos API policy doesn't allow apps to produce face clusters: the groups are the person's tags. Then they always choose the receiving account (primary or secondary) and albums and/or Drive folders (albums only in another account, since Offload can only put its own copies in albums). It runs the connector's sorting job (`lib/photos/sort.ts`) in the browser: each photo copied once, then filed into every person's album or folder. `copyPickedServer` and `runSort` take the byte relays as a parameter, so the browser sends pieces through `/api/photos/copy` (which also accepts `to: "drive"` for `relayChunkToDrive`). Previews are fetched from Google with the picker token; if the browser can't, `/api/photos/thumb` fetches them (only `*.googleusercontent.com`, nothing stored).
- **Sort by people** for Drive photos (`lib/people/`, `components/app/PeopleSorter.tsx`): select photos in Photos & videos and click Sort by people. It runs [@vladmandic/face-api](https://github.com/vladmandic/face-api) (TensorFlow.js, MIT) in the browser: SSD MobileNet finds faces in Drive's 1024 px preview of each photo (the file itself if there's no preview), and the face recognition model gives each face a 128-number descriptor. Faces are grouped by descriptor distance (`clusterFaces`: joins a group under 0.45 from its average and within 0.48 of every face in it, never two faces from one photo; then groups that are close on average are merged), strict on purpose, since merging a split person is one click. The person names and checks the groups (click a face to take a photo out, "Merge in…" lists the most alike groups first, faces seen in only one photo are folded away), then always chooses which linked account gets the folders: a parent folder with one Drive folder per person. In the account the photos are in, folders get shortcuts (no storage); in another account each photo is copied once (shared with it quietly for the copy, then unshared) and shortcuts fill the other folders (`lib/people/file.ts`). Nothing leaves the browser except the Drive calls; descriptors and face crops live in memory only. Albums aren't offered: Google's Photos API policy says not to use its APIs to produce face clusters, so this also only works on Drive photos, not picked Google Photos. The models (about 12 MB) are copied from `node_modules` to `public/models/faces` by `scripts/face-models.mjs` before `dev` and `build` (gitignored).

Setup: it uses the same `GOOGLE_CLIENT_ID` as the connector. In Google Cloud, that client needs your site under **Authorised JavaScript origins** (`https://www.offloadapp.space`, plus `https://offload-five-mu.vercel.app` while the old address is still in use), the **Gmail API**, **Photos Picker API** and **Photos Library API** must be enabled, `https://www.googleapis.com/auth/gmail.modify`, `photospicker.mediaitems.readonly` and `photoslibrary.appendonly` must be on the consent screen's **Data Access** list, and every account that signs in must be a test user while the consent screen is in Testing.

## Offload in AI apps (MCP connector)

The site also serves an MCP server at `/mcp`. Added as a custom connector in Claude, ChatGPT (Developer mode), Gemini CLI or any client that supports remote MCP servers with OAuth, it lets someone ask, in the chat, things like "what's taking up space in my Drive?", "move every video over 500 MB to my other account" or "show me my photos from 2019 month by month", and Claude does it.

When the connector is added, the person signs in with 2 to 5 Google accounts, first their main account (the one to free up) and then the ones that receive files. Because the connector holds them all, each transfer is requested by the sender and accepted by the receiver in the same step, so nobody has to open the other account. To change the set of accounts, remove the connector in Claude and add it again. Moved items keep their folder structure, and loose ones land in "Transferred from &lt;sender&gt;", just as in the web app.

Tools:

| Tool | What it does |
| --- | --- |
| `get_accounts` | Every linked account's storage: used, total, free, % used, status (ok / almost full / full) and what's using it, plus totals and which account has the most room. |
| `find_files` | Finds files or folders and says which account each is in. Without an account it searches all of them, so "where's my wedding video?" just works. Biggest first, by type (images, videos, documents, folders), minimum size, name, or inside a folder. `moved_only` lists what Offload moved into an account. |
| `find_duplicates` | Files stored more than once, by content, within one account or across all of them (`lib/drive/dupes.ts`, shared with the web app): sets biggest saving first, every copy's account, folder and date, a suggested copy to keep, and what removing the extra copies frees per account. `min_size_mb` (default 1) and `across_accounts_only`. Checks for about 40 seconds; if that's not enough, `complete_down_to` says which sizes are fully checked. |
| `remove_duplicates` | Moves the extra copies to Drive's Trash, one set at a time, after checking the kept copy is still there with the same content and skipping any copy that changed. Never deletes for good. Runs in steps with a `continue_token`. |
| `auto_balance_settings` | Reads or changes the auto-balance settings (on, `keep_below_percent`, `receiver_max_percent`, `what`, `kinds`, `min_size_mb`, `mode`), the same ones the web app and the bot use, and returns a `daily_check.prompt` to set up as a daily scheduled task in the AI app. |
| `balance_accounts` | Plans a balance (what would move from the main account, to which account, and how full each ends up); with `move: true` it moves them, in steps with a `continue_token`. |
| `folder_size` | Space the files an account owns inside a folder take up, subfolders included. |
| `photo_timeline` | Every photo and video stored in Google Drive, by year and by month (date taken from the file's camera data, else when it was added): photos, videos, size, video length, cameras, busiest month and year, split by account. Months carry `preview_ids` for `show_photos`. Big libraries run in steps with a `continue_token`. |
| `pick_google_photos` | Starts a Google Photos picker session for an account and returns a `picker_url` for the person to open, pick (up to 2,000) and press Done, plus a `photos_session`. Google only lets apps see picked photos (the library-wide read scopes were removed in March 2025). |
| `picked_photos` | The same year and month timeline for the picked Google Photos (no sizes: the Picker API doesn't give them). Says so if the person hasn't pressed Done yet. |
| `show_photos` | Up to 12 small previews returned as MCP image content, so the assistant can show and describe them: Drive file IDs, or a `photos_session` with an optional `period` (`2019`, `2019-07`) and `offset`. |
| `copy_google_photos` | Copies the picked Google Photos (all, or only `items`: the numbers `show_photos` gives) into another linked account. With `to=photos` (default) they go into its Google Photos, in `album_id` (an album Offload made), a new `album_title`, or a new "Copied from &lt;email&gt;"; with `to=drive` into its Google Drive, in `folder_id` or a new "Copied from &lt;email&gt; (Google Photos)" folder (the receiving account can then be the same one). Uses the same piece-by-piece relay code as the web app (`lib/photos/relay.ts`, called directly; `relayChunkToDrive` for Drive). Each call returns `copies`, the new items' IDs by item number. Runs in steps of about 35 seconds; a big video can stop halfway and carry on. Originals stay put, and the pick stays open so the same photos can be copied somewhere else too. |
| `create_photos_album` | Makes an empty album in a linked account's Google Photos (`title`, `account`) and returns its `album_id` and link. |
| `add_to_photos_album` | Adds copies Offload made (IDs from `copy_google_photos`) to an album Offload made, in the same account (`albums.batchAddMediaItems`). One copy can be in many albums without using more storage, so sorting into albums (one per person, say) is: copy once, then add each copy to the rest of its albums. |
| `sort_photos` | Sorts picked Google Photos into groups in one job: `groups` is a list of names and item numbers (the AI works these out from `show_photos` and agrees them with the person; Offload does no face recognition and keeps no face data). Makes an album per group (`to=photos`), a folder per group inside one parent folder (`to=drive`), or both, in the receiving account; copies each photo once, then files it into every group it's in: the same copy in more albums (`albums.batchAddMediaItems`), or in Drive the file in its first group's folder and shortcuts in the others. Also makes an album (or the parent folder) named `title` with every sorted photo. Runs in steps with a `continue_token`, filing each step's copies before the next (`lib/photos/sort.ts`). |
| `add_to_drive_folder` | Puts Drive files into a folder in the same account: `how=move` moves them there, `how=shortcut` adds a shortcut and leaves them where they are (no storage; Drive keeps each file in one folder, so this is how one photo goes into several folders). |
| `create_drive_folder` | Makes an empty folder in a linked account's Drive (`name`, `account`, optional `parent_id`; My Drive by default) and returns its ID and link; `add_to_drive_folder` files things into it. |
| `find_contacts` | Looks up a name (or part of an email) in the saved contacts and "Other contacts" of every linked account that allowed it (People API `people:searchContacts` and `otherContacts:search`, read-only, `readMask=names,emailAddresses`), and returns names and emails for the person to pick from (`lib/share/contacts.ts`). Nothing is stored. |
| `share_drive_folder` | Shares a Drive folder with confirmed `emails` (view or comment, never edit; Google emails them a link unless `notify=false`, with an optional `message`) and/or `anyone_with_link`. Also shares, quietly, the files the folder's shortcuts point to outside it, so a photo filed in several people's folders opens for each of them; that part runs in `continue_token` steps (`lib/share/drive.ts`). Google Photos albums can't be shared through the API. |
| `check_new_photos` | Watches for new events in Google Photos. Remembers each account's Google Photos storage (Google reports it together with Gmail: `usage` minus `usageInDrive`) and says when it grew by `threshold_mb` (100 MB by default) or more in about a day: a trip, a wedding, a party. The figure lives in a metadata-only file in each account's Drive `appDataFolder` (`appProperties`: sizes and dates only, hidden from Drive, no storage). The baseline moves forward once a day, so several checks a day still add up a day's uploads. An event stays open until `resolve=sent` (its photos were shared) or `resolve=skipped`; `stop=true` deletes the note. Offload can't run on a schedule itself (no database, no sign-ins between chats), so the daily check is a scheduled task in the AI app: the result's `daily_check.prompt` is the prompt for it, and the `watch_new_photos` starter prompt sets it up. On a yes, the instructions walk Claude through the plan: pick the event's photos (`pick_hint` says which days), group them by person, ask who each person is, `find_contacts`, confirm, `sort_photos` with `to=drive` (a folder per person, named after them), `share_drive_folder` per person, then `resolve=sent`. (`lib/photos/watch.ts`) |
| `transfer_files` | Moves files and folders (with their contents) from one linked account to another (`from_account`, `to_account`; with two accounts the receiver defaults to the other one). Big jobs run in steps of about 40 seconds and hand back a `continue_token`; Claude keeps calling until `done` is true. Safe to repeat, and reversible by transferring back. |

Google's add-only Photos access has limits Offload can't get round: it can't list or read the person's albums, add to albums they made in Google Photos, put photos that were already in an account into an album, or delete anything. Offload only ever adds its own copies to its own albums.

The photo tools live in `lib/photos/connector.ts`. The Google Photos ones need the two optional Photos permissions on Google's consent screen when the accounts are linked (`photospicker.mediaitems.readonly` and `photoslibrary.appendonly`, the same ones the web app uses); which ones each account granted is kept with its sealed sign-in. Connections made before Google Photos support, or accounts that left those boxes unticked, still work for Drive, and the Photos tools tell the person to reconnect.

Every tool result starts with a `message`: one plain sentence Claude can pass on as it is, such as "Moved 41 files and 2 folders (6.2 GB) from you@gmail.com to archive@gmail.com. Skipped 3 that belong to someone else." or, mid-job, "Still moving: 120 files so far (3.4 GB). Carrying on…". After a move it also says roughly where the sending account's storage should land once Google catches up.

Moved items remember where they came from: each folder or file you picked gets private Drive `appProperties` (`offloadedFrom`, `offloadedAt`); files inside a moved folder aren't tagged one by one, which halves the receiving account's work per file that only this OAuth client can see, and `find_files` shows them as `moved_here_from` and `moved_on`. Where a file is now is always read live from Drive, so it can't go stale.

There's no database. The connector is its own OAuth server for Claude (discovery, dynamic client registration, PKCE), and everything it has to remember, the two Google sign-ins included, is sealed with AES-256-GCM under `MCP_TOKEN_SECRET` and held by Claude as its token.

### Setup

1. **Google Cloud.** Use the standard Google Cloud project from the Google Photos setup (or any standard project). Enable the **Google Drive API** there. On the consent screen, make sure the `openid`, `email`, `https://www.googleapis.com/auth/drive` and `https://www.googleapis.com/auth/drive.appdata` (non-sensitive; `check_new_photos` keeps its note there) scopes are listed (plus `photospicker.mediaitems.readonly` and `photoslibrary.appendonly`, with the **Photos Picker API** and **Photos Library API** enabled, for the photo tools; and `contacts.readonly` and `contacts.other.readonly`, with the **People API** enabled, for `find_contacts`), and while it's in testing, add each Google account that will connect as a test user.
2. **OAuth client.** Under **Clients**, create a **Web application** client (or add to an existing one) with this authorised redirect URI:

   ```
   https://YOUR-SITE/oauth/callback
   ```
3. **Vercel environment variables:**

   | Variable | Value |
   | --- | --- |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | That client's ID and secret. |
   | `MCP_TOKEN_SECRET` | At least 32 random characters, e.g. from `openssl rand -base64 48`. Changing it signs every connection out. |
   | `MCP_PUBLIC_URL` | Optional. The site's public address, if requests reach it under another host name. |

4. **Redeploy**, then add `https://YOUR-SITE/mcp` as a custom connector and connect:
   - **Claude:** Settings → Connectors → Add custom connector.
   - **ChatGPT:** turn on Developer mode in Settings, then add a new connector.
   - **Gemini CLI:** in `~/.gemini/settings.json`, add `"mcpServers": { "offload": { "httpUrl": "https://YOUR-SITE/mcp" } }`, then run `/mcp auth offload`.

   The connector registers each app itself (dynamic client registration) and accepts any https return address, or http on localhost for command-line clients.

While the consent screen's publishing status is **Testing**, Google lets only test users sign in and expires the sign-ins after 7 days. When that happens Claude says so, and the person removes and adds the connector again. Publishing the app (for the Drive scope that means Google's verification) removes both limits.

To try it locally: `npm run build && npm start` with the three variables set, add `http://localhost:3000/oauth/callback` to the OAuth client, and point an MCP client such as the MCP Inspector at `http://localhost:3000/mcp`.

## Offload in Telegram (bot)

A plain command bot, no AI, using the same Drive engine as the web app and the connector. It only answers in private chats.

| Command | What it does |
| --- | --- |
| `/start`, `/link` | Sends a button to link 2 to 5 Google accounts, main account first. It reuses the connector's sign-in pages (`/oauth/callback`); the flow carries the Telegram chat id instead of an AI app's request, and Finish saves the accounts for that chat and messages it. |
| `/storage` | Storage of every linked account, numbered. |
| `/big [videos\|photos\|media\|documents] [n]` | The 15 biggest files in the fullest account (or account n). |
| `/find <words>` | Folders and files by name, in every account. |
| `/move 1 3 5-8 [to n]` | Moves items from the last list to the other account (or account n), after a Confirm button. Progress is shown by editing the message. Big jobs keep going in 40-second steps for up to 30 minutes; sending the same `/move` again carries on, since moved items are skipped. |
| `/balance` | What auto-balancing would move from the main account right now, with a Move button. |
| `/autobalance [on\|off] [80] [ask\|auto] [new\|any] [media\|all]` | Shows or changes the auto-balance settings (shared with the web app and the connector). |
| `/unlink` | Forgets the accounts and revokes Offload's Google sign-in for them. |

Telegram can't send a sealed token back with every message the way an MCP client does, so the bot keeps each chat's accounts in one JSON file, `TELEGRAM_DATA_DIR/telegram.json` (default `./.data`). Each chat's record is sealed with `MCP_TOKEN_SECRET`, so the file holds no readable tokens. **On Railway, add a volume and set `TELEGRAM_DATA_DIR` to its mount path**, or every deploy signs everyone out. The bot runs on one instance; with several replicas, move the store to Redis or Postgres.

Setup:

1. In Telegram, message [@BotFather](https://t.me/BotFather), send `/newbot` and copy the token.
2. In Railway, set `TELEGRAM_BOT_TOKEN` to it, `TELEGRAM_WEBHOOK_SECRET` to a random string (letters, digits, `_` and `-`, up to 256), and `TELEGRAM_DATA_DIR` to the volume's path. Optionally `TELEGRAM_BOT_USERNAME`, otherwise it's looked up.
3. Register the webhook once:

   ```bash
   curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
     -d url=https://www.offloadapp.space/api/telegram \
     -d secret_token=$TELEGRAM_WEBHOOK_SECRET \
     -d 'allowed_updates=["message","callback_query"]'
   ```

4. Optional: send BotFather `/setcommands` with `storage - Storage of each account`, `big - Biggest files`, `find - Find files by name`, `move - Move files from the last list`, `balance - Check auto-balancing now`, `autobalance - Auto-balance settings`, `link - Link Google accounts`, `unlink - Forget my accounts`, `help - What I can do`.

The Google OAuth client needs nothing new: the bot signs in through the same `/oauth/callback` redirect as the connector.

## Auto-balancing

Keeps the main account under a limit by handing files to the other linked accounts, the one with the most room first. It's off until the person turns it on.

- **Settings live in Google, not here.** They're the `appProperties` of one small file in the main account's hidden app data folder (`drive.appdata` scope, `offload-settings`), so the web app, the connector and the bot all read and write the same settings, and Offload still has no database. The web app asks for the scope only when Settings is opened.
- **Planning** (`planBalance`): when the main account is over its limit, it aims for 5 points under (80% → 75%) so it doesn't run again the next day for a few megabytes. Each receiver takes files only up to its own cap. Files Offload already moved in (tagged `offloadedFrom`) never move again, so two accounts can't pass files back and forth, and because Google's storage figures can lag by hours, a balance run in the last 24 hours is subtracted before deciding.
- **Moving** (`runBalance`) uses the same ownership transfer as everything else, with `keepInPlace`: the file stays in the same folder in the main account, which keeps edit access; only the owner (and so whose storage it counts against) changes. Nothing is copied or deleted.
- **When it runs:** whenever the web app is opened with two or more accounts; daily in an AI app, if the person sets up the scheduled task `auto_balance_settings` suggests; and daily for Telegram, from `GET /api/telegram/balance`. That endpoint needs `Authorization: Bearer $CRON_SECRET`. On Vercel, `vercel.json` schedules it (03:30 UTC) and Vercel sends the header itself once `CRON_SECRET` is set. On Railway, add a cron service that runs `curl -H "Authorization: Bearer $CRON_SECRET" https://www.offloadapp.space/api/telegram/balance` once a day. For each chat with auto-balancing on, it moves and reports (mode auto) or sends the plan with a Move button (mode ask).

## Early access and the waitlist

Offload is open to its first `ACCESS_LIMIT` people (100 by default); everyone after that joins a waitlist. A person counts once, by the first account they sign in with (the connector's main account, or the web app's first account); their other linked accounts don't take spots. The list is a Google Sheet (`lib/access/sheet.ts`) with two tabs, made automatically on first use:

| Tab | Columns | |
| --- | --- | --- |
| `Users` | Email, Joined, Via | Who's in. Delete a row to free a spot. |
| `Waitlist` | Email, Joined, Via, Name | Who's waiting, in order. To let someone in, move their row to `Users` (or raise `ACCESS_LIMIT`). |

- **Connector:** `/oauth/callback` checks the main account. If it's full, the person sees "You're on the waitlist (#N)", Offload revokes the Google sign-in it just got, and the connection doesn't finish. Connections made before the gate keep working until they reconnect.
- **Web app:** after the first sign-in, the browser sends that token to `/api/access`, which checks with Google that it was issued to Offload's client and which account it's for, then admits or waitlists it. It isn't stored. Accounts already signed in in a browser aren't re-checked.
- **Waitlist form:** `/waitlist` (email and optional name, with a honeypot field) posts to `/api/waitlist`.
- If the sheet can't be reached, people are let in rather than locked out (the error is logged). Without the variables below the gate is off.

Setup:

1. Create a Google Sheet (any name) and copy its ID from the URL (`docs.google.com/spreadsheets/d/<ID>/edit`).
2. In the Google Cloud project, enable the **Google Sheets API**, create a **service account** (IAM & Admin → Service accounts), and add a JSON key for it.
3. Share the sheet with the service account's email (`…@….iam.gserviceaccount.com`) as **Editor**.
4. Vercel environment variables:

   | Variable | Value |
   | --- | --- |
   | `WAITLIST_SHEET_ID` | The sheet's ID. |
   | `GOOGLE_SERVICE_ACCOUNT_KEY` | The whole JSON key file (or it base64-encoded). |
   | `ACCESS_LIMIT` | Optional. How many people get in; 100 by default. |

5. Redeploy.

## Limits

- Personal Gmail accounts. Work and school accounts usually block transfers outside their organisation.
- Only files you own can be transferred.
- Google Photos items are copied, not moved: space frees up only once the originals are deleted. A file Google won't send in pieces can't be copied if it's over 100 MB.
- Sign-ins last about an hour; a longer job pauses once and asks for a click on Continue.
- Drive, Gmail, Google Photos and Contacts access are sensitive or restricted Google permissions: past 100 users, the app needs Google's verification (for Drive and Gmail, including a security assessment; the read-only Contacts scopes are sensitive, not restricted).

Offload isn't affiliated with Google. Google Drive and Gmail are trademarks of Google LLC.

### Starter prompts

The connector also offers starter prompts, which AI apps list as slash commands or in a + menu: `free_up_space`, `find_a_file`, `photo_timeline`, `copy_google_photos`, `sort_photos`, `find_duplicates`, `auto_balance` and `watch_new_photos`. When someone opens Offload without a task, the server instructions have the AI show their storage and offer these as a numbered list, leading with the one their storage points to.
