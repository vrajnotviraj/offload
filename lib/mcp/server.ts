import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { addToFolder, count, createFolder, describeFind, findFiles, folderIn, folderSize, human, listing, storage, transfer } from "@/lib/drive/engine";
import type { SizeState, TransferState } from "@/lib/drive/engine";
import { findDuplicates, nameFolders, removeDuplicates, driveTrashUrl, type RemoveResult } from "@/lib/drive/dupes";
import { describeSettings, planBalance, readSettings, runBalance, saveSettings, startBalance, type BalanceState } from "@/lib/drive/balance";
import { packCursor, unpackCursor } from "./cursor";
import type { Account } from "./google";
import { accessToken } from "./google"; // importing it also registers the server-side Google token source
import {
  addToAlbum,
  copyPickedServer,
  copyResult,
  createAlbum,
  drivePreviews,
  driveTimeline,
  driveTimelineResult,
  inPeriod,
  MAX_PREVIEWS,
  LARGE_PREVIEW_PX,
  MAX_LARGE_PREVIEWS,
  pickedPreviews,
  pickedResult,
  picked,
  startPick,
  type CopyState,
  type DriveTimelineState,
  type PickToken,
  type Preview,
} from "@/lib/photos/connector";
import { CANT_DELETE_PHOTOS, googlePhotosUrl } from "@/lib/photos/engine";
import { MAX_GROUPS, runSort, sortResult, startSort, type SortState } from "@/lib/photos/sort";
import { checkAccount, DAILY_CHECK_PROMPT, eventSentence, pickHint, resolveEvent, stopWatching } from "@/lib/photos/watch";
import { findContacts } from "@/lib/share/contacts";
import { MAX_SHARE_EMAILS, runShare, shareResult, startShare, type ShareState } from "@/lib/share/drive";

/** How long one transfer_files call works before handing back a continue_token. */
const TRANSFER_BUDGET_MS = 40_000;
/** How long one photo_timeline or copy_google_photos call works before handing back a continue_token. */
const PHOTOS_BUDGET_MS = 35_000;
/** How long one find_duplicates call checks files, and one remove_duplicates call trashes them. */
const DUPES_BUDGET_MS = 40_000;
/** How long one balance_accounts call works (planning included) before handing back a continue_token. */
const BALANCE_BUDGET_MS = 40_000;
/** The prompt for the AI app's daily scheduled task that keeps the main account balanced. */
const BALANCE_DAILY_PROMPT =
  "Use Offload's balance_accounts to check my main Google account against my auto-balance settings. If a balance is needed and my settings say mode auto, " +
  "call balance_accounts again with move=true (and continue_token until done) and tell me what moved. If my settings say ask, tell me what it would move and ask me first. If nothing is needed, just say so in one line.";
/** How long one share_drive_folder call spends sharing the files a folder's shortcuts point to. */
const SHARE_BUDGET_MS = 35_000;

const INSTRUCTIONS = `Every result starts with "message": a plain summary you can pass on to the person as it is, adding detail from the rest of the result where it helps.

Getting started: when the person first brings Offload into a conversation without a clear task ("open Offload", "what can Offload do?"), call get_accounts, show their storage, and then offer these popular options as a short numbered list, so they can just pick one:
1. Free up space: find the biggest files in the fullest account and move them to the account with the most room.
2. Find a file: "where is my X?" across every linked account.
3. Photo timeline: how many photos and videos are in Drive, year by year and month by month.
4. Copy Google Photos to another account: pick photos and copy them over in original quality.
5. Sort photos into albums or folders: pick photos, group them (by person, trip, place) and file each group into its own album or Drive folder.
6. Watch for new events: a daily check that spots when Google Photos grows by 100 MB or more (a trip, a wedding, a party) and offers to send that event's photos to the people in them.
7. Find duplicates: files stored more than once, in one account or across accounts, and the space removing the extra copies frees.
8. Auto-balance: keep the main account under a limit (say 80%) by handing new files over to the other accounts, checked once a day.
Leave out options that don't fit (with one account, nothing can move between accounts), and lead with the one their storage points to (an account almost full → free up space). When they already asked for something specific, do that instead of listing options.

Offload moves Google Drive files between the person's own Google accounts (2 to 5 of them, linked when the connector was added) by transferring ownership, which frees storage in the account they leave. The first linked account is their main account.

Storage: get_accounts returns every account's storage. Show it as a small table (account, used, total, free, % used, status) followed by one line on which account has the most room. Google can take a few hours to update these numbers after a move.

Finding things: call find_files without account to search every linked account at once; each result group says which account holds those files (the owner, whose storage they use). The folders and files Offload moved are tagged with where they came from and when (moved_here_from, moved_on); a moved folder's contents aren't tagged one by one, they're inside the tagged folder. find_files with moved_only lists them (kind=folders for the folders).

Moving: get_accounts → find_files / folder_size to pick what to move → confirm with the person, listing what will move, how much space it frees, and which account receives it → transfer_files. With more than two accounts, ask which account should receive the files unless the person said so; get_accounts shows which has the most room. If transfer_files returns done: false, call it again with only continue_token until done is true, and tell the person how far it's got.

Only files the sending account owns can be moved; files owned by anyone else are skipped. Moved items keep their folder structure; loose ones land in "Transferred from <sender>" in the receiving account's My Drive. A transfer can be undone by moving the items back. Nothing is deleted.

Duplicates: find_duplicates checks every linked account (biggest files first) for files stored more than once, by content, whatever they're called, and suggests which copy of each to keep (shared copies first, then the account with the most room, then the oldest). Show the sets as a short table (file, copies, where each copy is, which is kept, space freed), biggest saving first, then the total and what each account gets back. If it returns done: false, say which sizes it covered (complete_down_to) and offer to check smaller files with a higher min_size_mb or to use the web app. Before remove_duplicates, confirm with the person: list what goes to the Trash and what's kept, and let them change which copy is kept. remove_duplicates only moves copies to the Trash, never deletes for good, and checks first that the kept copy is still there with the same content. Space frees once Drive's Trash is emptied (Drive empties it after 30 days, or the person does it themselves): pass on the trash links.

Auto-balancing: auto_balance_settings reads or changes the settings, which live in a private note in the main account's Drive and are shared with the Offload web app and Telegram bot. They say: keep the main account under keep_below_percent; never fill another account past receiver_max_percent; what moves (new = files added since balancing was turned on, biggest first; any = any file, untouched longest first); which kinds (all, or photos and videos); a minimum size; and mode (ask first, or move automatically). When the person wants it on, agree the settings with them, save them, then set up a daily scheduled task in this app with daily_check.prompt if the app has scheduled tasks (if not, tell them to ask "balance my accounts" now and then; the web app and Telegram bot also check). balance_accounts without move only plans: which files would go to which account and where the main account would end up. With move=true it moves them: only after the person said yes, or in the daily task when the settings' mode is auto. Moved files stay in the same folders in the main account's Drive (it keeps edit access); only ownership changes, so they stop counting against its storage.

Folders: create_drive_folder makes an empty folder in any linked account's Drive (in My Drive, or inside parent_id) and returns its folder_id. add_to_drive_folder files things into a folder in the same account: how=move moves them there; how=shortcut leaves them where they are and adds a shortcut (no extra storage), which is how one file goes into several folders, since Drive keeps each file in one folder.

Sharing: share_drive_folder shares a Drive folder with people by email (view or comment, never edit) and/or by "anyone with the link". To share a sorted person's folder: ask the person who that group is (never guess who someone is from their face, and never look anyone up the person didn't name) → find_contacts with the name they gave → show the matches and let them pick (or type an email) → confirm the folder, every email address, the access, and that Google will email them → share_drive_folder. If find_contacts says contacts aren't allowed, ask for the email address instead. Google Photos albums can't be shared by Offload: the person shares them in Google Photos (Share on the album). Sharing is undone with Share on the folder in Drive.

Photos come in two kinds, and Google treats them differently:
- Photos and videos stored in Google Drive: photo_timeline counts all of them, month by month and year by year (count, size, video length, cameras, busiest month and year), and gives preview_ids for each month. If it returns done: false, call it again with only continue_token. Show the years as a small table, then the months the person asks about.
- The Google Photos library: Google only lets apps see photos the person picks. pick_google_photos returns a picker_url: give it to the person as a link, ask them to choose photos (they can pick up to 2,000) and press Done, and wait for them to say they've finished before calling picked_photos. Don't call picked_photos repeatedly while they're picking. picked_photos gives the same month and year timeline for the picked photos.
- show_photos shows small previews in the chat: pass Drive file IDs (preview_ids from photo_timeline, or IDs from find_files with kind=media), or a photos_session with an optional period (2019, or 2019-07) for picked Google Photos. Each picked preview has an item number (its place in the whole pick): use those numbers when talking about photos and in copy_google_photos's items. Describe what's in them if the person asks.
- copy_google_photos copies picked Google Photos (all of them, or only items) into another linked account: its Google Photos (to=photos, the default) into an album, or its Google Drive (to=drive) into a folder. Album: album_id (from create_photos_album), album_title (a new one with that name), or by default a new "Copied from <account>". Folder: folder_id, or by default a new "Copied from <account> (Google Photos)". Confirm first. While done is false, call again with only continue_token. Each call returns copies: the new items' ids, by item number; keep them. Originals stay put; the person deletes them in Google Photos to free the space. The pick stays usable, so the same photos can also be copied to Drive. Drive photos are moved with transfer_files instead.
- create_photos_album makes an empty album in a linked account's Google Photos and returns its album_id.
- add_to_photos_album puts copies Offload made (ids from copy_google_photos's copies) into another album Offload made, in the same account. A photo in several albums is one copy and uses no extra storage, so copy each photo once and add it to the rest of its albums with add_to_photos_album, rather than copying it again.
- What Google doesn't allow, so don't offer it: listing or reading the person's albums, adding to albums they made in Google Photos, putting photos that were already in an account into an album, deleting anything from Google Photos. Offload only ever adds its own copies to its own albums; the person adds their existing photos in Google Photos.
- Sorting photos into groups (one per person, place, trip, anything): pick → show_photos (every page, with offset) → you work out the groups from what you see and list them for the person by item number, with a short description of each group rather than a name you guess → they confirm or correct → sort_photos with the groups. When grouping by person, make one group per person across the whole pick, not per outfit or day: people change clothes between days, so match them by face (show_photos with size=large on the photos you're unsure about, and compare faces, hair, glasses and build), and use clothing only to follow someone within one event. If a match across days is uncertain, say so and ask rather than splitting or merging silently. It makes an album and/or Drive folder per group in the receiving account, copies each photo once, and files it into every group it belongs to (one copy in several albums; in Drive, the file in its first group's folder and shortcuts in the rest). Offload itself doesn't recognise anyone: the groups are what you and the person agreed. Say when a match is a guess (small previews, similar outfits), and never name a person the person hasn't named. For one-off filing, create_photos_album / create_drive_folder, copy_google_photos and add_to_photos_album / add_to_drive_folder still work step by step.
- If a tool says an account hasn't allowed Google Photos, pass on its message: the person reconnects Offload and leaves the Google Photos boxes ticked.
- New events (check_new_photos): Offload remembers each account's Google Photos storage (Google counts it together with Gmail) and treats growth of 100 MB or more in about a day as a new event. The first call only starts watching. Offload can't run on a schedule itself, so when the person wants the daily check, set up a daily scheduled task in this app with daily_check.prompt if the app has scheduled tasks; if it doesn't, tell them to ask "any new photos?" now and then. When check_new_photos reports an open event, tell the person how much arrived and when, and ask one question: do they want to send that event's photos to the people in them? Never start picking, copying or sharing before they say yes.
  - If no: check_new_photos with resolve=skipped, so it isn't raised again.
  - If yes, plan the whole thing with them, step by step: (1) pick_google_photos for the account the event is in, passing on pick_hint so they choose the event's photos (Offload has no face or text recognition and can't see the library until they pick); (2) show_photos on every page, then propose one group per person across the whole event, by item number with a short description of each person, never a guessed name; (3) ask who each person is; (4) find_contacts for each name they give and let them pick the email (or type it); (5) show the full plan before anything is made: a parent Drive folder for the event, one folder inside it per person named after them, how many photos each gets, which account the copies go to (Drive copies use that account's storage: get_accounts shows which has room), and who each folder is shared with (view access, and Google emails them a link); (6) on their yes, sort_photos with to=drive, the groups named after the people, and title set to the event's name; (7) share_drive_folder for each person's folder with that person's email only; (8) check_new_photos with resolve=sent. Use Drive folders, not albums, because Offload can't share Google Photos albums.
- Offload can't delete anything from Google Photos, and Google doesn't let any app do it. Every Google Photos result's message ends by saying so, with a link to the account's Google Photos: always pass that part on, after every Google Photos action, so the person knows deleting the originals (to free the space) is something they do themselves in Google Photos. Never offer to delete them or suggest Offload will.`;

function text(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

/** Ends a Google Photos result's message with the reminder that Offload can't delete from Google Photos, and links `email`'s. */
function withPhotosNote<T extends object>(data: T, email?: string) {
  const link = email ? googlePhotosUrl(email) : "https://photos.google.com";
  const note = `${CANT_DELETE_PHOTOS} ${email ? `${email}'s Google Photos` : "Google Photos"}: ${link}`;
  const message = (data as { message?: unknown }).message;
  return {
    ...data,
    message: typeof message === "string" && message ? `${message} ${note}` : note,
    deleting_google_photos: { offload_can_delete: false, note: CANT_DELETE_PHOTOS, open_google_photos: link },
  };
}

const photosText = (data: object, email?: string) => text(withPhotosNote(data, email));

function failure(e: unknown) {
  return { isError: true, content: [{ type: "text" as const, text: e instanceof Error ? e.message : String(e) }] };
}

/** `site` is this deployment's address (e.g. https://offload.example), so AI apps can show Offload's icon and link. */
export function buildServer(accounts: Account[], site?: string): McpServer {
  const server = new McpServer(
    {
      name: "offload",
      title: "Offload",
      version: "1.8.0",
      description:
        "Move Google Drive files between your Google accounts, see how much space each one has, find duplicate files across them, browse your photos month by month and year by year, copy Google Photos to another account's Google Photos or Drive, sort them into new albums and folders, and share folders with people from your contacts.",
      ...(site
        ? {
            websiteUrl: site,
            icons: [
              { src: `${site}/icon-512.png`, mimeType: "image/png", sizes: ["512x512"] },
              { src: `${site}/icon-192.png`, mimeType: "image/png", sizes: ["192x192"] },
              { src: `${site}/icon.svg`, mimeType: "image/svg+xml", sizes: ["any"] },
            ],
          }
        : {}),
    },
    { instructions: INSTRUCTIONS }
  );
  const main = accounts[0];
  const list = accounts.map((x) => x.e).join(", ");

  const find = (email: string): Account => {
    const e = email.trim().toLowerCase();
    const hit = accounts.find((x) => x.e === e);
    if (!hit) throw new Error(`${email} isn't linked. The linked accounts are ${list}.`);
    return hit;
  };
  const emailArg = (what: string) => z.string().optional().describe(`${what} One of: ${list}.`);

  server.registerTool(
    "get_accounts",
    {
      title: "Storage of every linked account",
      description:
        "Shows every linked Google account with its storage: used, total, free, % used, status (ok / almost full / full) and what's " +
        "using it (Drive, Drive trash, Gmail and Photos), plus totals and which account has the most room. Use it for " +
        "\"how much space do my accounts have?\" and before choosing where to move files.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      try {
        const all = await Promise.all(accounts.map(storage));
        const rows = all.map(({ bytes, ...row }, i) => ({ ...row, role: i === 0 ? "main" : "linked" }));
        const limited = all.filter((s) => s.bytes.total !== null);
        const sum = (f: (s: (typeof all)[number]) => number) => limited.reduce((n, s) => n + f(s), 0);
        const byFree = [...limited].sort((x, y) => y.bytes.free! - x.bytes.free!);
        const byUse = [...limited].sort((x, y) => y.percent_used! - x.percent_used!);
        const unlimited = all.filter((s) => s.bytes.total === null).map((s) => s.email);
        const totalLine = limited.length
          ? `${human(sum((s) => s.bytes.used))} used of ${human(sum((s) => s.bytes.total!))}, ${human(sum((s) => s.bytes.free!))} free` +
            (unlimited.length ? ` (not counting ${listing(unlimited)}, which ${unlimited.length === 1 ? "has" : "have"} unlimited storage)` : "")
          : "all on unlimited plans";
        const tight = all.filter((s) => s.status === "full" || s.status === "almost full");
        const message = [
          `${count(all.length, "linked account")}: ${totalLine}.`,
          ...tight.map((s) => `${s.email} is ${s.status} (${s.percent_used}%).`),
          ...(byFree[0] && all.length > 1 ? [`${byFree[0].email} has the most room (${byFree[0].free} free).`] : []),
        ].join(" ");
        return text({
          message,
          accounts: rows,
          total: limited.length
            ? {
                used: human(sum((s) => s.bytes.used)),
                total: human(sum((s) => s.bytes.total!)),
                free: human(sum((s) => s.bytes.free!)),
                ...(limited.length < all.length ? { note: "Accounts with unlimited plans aren't in the total." } : {}),
              }
            : null,
          most_free_space: byFree[0] ? `${byFree[0].email} (${byFree[0].free} free)` : null,
          fullest: byUse[0] ? `${byUse[0].email} (${byUse[0].percent_used}% used)` : null,
          note: "Figures come from Google and can take a few hours to catch up after files move.",
        });
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "find_files",
    {
      title: "Find files in your accounts",
      description:
        "Finds Drive files or folders and says which linked account each one is in (the account that owns it, whose storage it uses). " +
        "Leave account out to search every linked account at once: use that for \"where is my X?\" and for the biggest files overall. " +
        "Biggest first by default. Filter by kind, min_size_mb, name_contains or folder_id. moved_only lists the files (or, with kind=folders, " +
        "the folders) Offload moved "+
        "into an account, with where they came from and when (moved_here_from, moved_on); files inside a moved folder are covered by the folder. Returns IDs for transfer_files.",
      inputSchema: {
        account: emailArg("Search only this account. Leave out to search all of them."),
        kind: z
          .enum(["all", "images", "videos", "media", "documents", "folders"])
          .default("all")
          .describe("media = images and videos. documents = Google Docs, Sheets, Slides and other Google files."),
        min_size_mb: z.number().min(0).optional().describe("Only files at least this big, in MB."),
        name_contains: z.string().max(200).optional().describe("Matches whole words at the start of names, as Drive search does."),
        folder_id: z.string().optional().describe("Only items directly inside this folder."),
        moved_only: z.boolean().default(false).describe("Only items Offload moved here from another linked account."),
        sort: z.enum(["largest", "newest", "name"]).default("largest"),
        limit: z.number().int().min(1).max(100).default(25).describe("Per account."),
        page_token: z.string().optional().describe("next_page_token from a previous result. Needs account set to that result's account."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ account, moved_only, ...args }) => {
      try {
        if (args.page_token && !account) throw new Error("page_token belongs to one account: pass that account too.");
        const targets = account ? [find(account)] : accounts;
        const results = await Promise.all(
          targets.map((acct) => {
            const others = accounts.filter((x) => x.e !== acct.e).map((x) => x.e);
            return findFiles(acct, { ...args, moved_from: moved_only ? others : undefined });
          })
        );
        if (results.length === 1) return text(results[0]);
        const found = results.reduce((n, r) => n + r.count, 0);
        const filter = { ...args, moved_from: moved_only ? ["x"] : undefined };
        const where = results.filter((r) => r.count).map((r) => `${r.count} in ${r.account}${args.kind === "folders" ? "" : ` (${r.total_size})`}`);
        const empty = results.filter((r) => !r.count).map((r) => r.account);
        const message = found
          ? `Found ${describeFind(filter, found)}: ${listing(where)}.` + (empty.length ? ` Nothing in ${listing(empty)}.` : "") +
            (results.some((r) => r.next_page_token) ? " There are more; ask for the next page of an account to see them." : "")
          : `No ${describeFind(filter, 2).replace(/^2 /, "")} in any linked account.`;
        return text({
          message,
          searched: accounts.map((x) => x.e),
          note: "Each file is in exactly one account: the one that owns it. Results are per account.",
          results,
        });
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "folder_size",
    {
      title: "Folder size",
      description:
        "Adds up the files an account owns inside a folder, subfolders included: the space moving that folder would free.",
      inputSchema: {
        folder_id: z.string(),
        account: emailArg(`Account the folder is in. Defaults to ${main.e}.`),
        continue_token: z.string().optional().describe("From a previous call on a big folder."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        const acct = args.account ? find(args.account) : main;
        const prev = args.continue_token ? unpackCursor<SizeState>(args.continue_token, "size") : undefined;
        const { state, ...res } = await folderSize(acct, args.folder_id, prev);
        return text(state ? { ...res, continue_token: packCursor(state), note: "Big folder: call folder_size again with continue_token." } : res);
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "create_drive_folder",
    {
      title: "Make an empty Drive folder",
      description:
        "Makes an empty folder in one linked account's Google Drive: in My Drive, or inside another folder (parent_id, from find_files " +
        "with kind=folders). Returns its folder_id and link. Use it when the person wants a new folder, for example to sort things into.",
      inputSchema: {
        name: z.string().min(1).max(255).describe("The new folder's name."),
        account: emailArg(`Account whose Drive gets the folder. Defaults to ${main.e}.`),
        parent_id: z.string().optional().describe("Folder to put it in. Leave out for My Drive."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (args) => {
      try {
        return text(await createFolder(args.account ? find(args.account) : main, args.name, args.parent_id));
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "add_to_drive_folder",
    {
      title: "Put files into a Drive folder",
      description:
        "Puts Drive files or folders into a folder, all in one linked account's Drive. how=move moves each one there (out of where it was). " +
        "how=shortcut leaves it where it is and adds a shortcut to it in the folder, which uses no storage: use that to put one file in " +
        "several folders, because Drive keeps each file in exactly one folder. IDs come from find_files, or from copy_google_photos's copies " +
        "(with to=drive). To move files to another account, use transfer_files instead.",
      inputSchema: {
        ids: z.array(z.string()).min(1).max(200).describe("Drive file or folder IDs."),
        folder_id: z.string().describe("The folder to put them in (from create_drive_folder or find_files with kind=folders). root = My Drive."),
        how: z.enum(["move", "shortcut"]).default("move"),
        account: emailArg(`Account whose Drive the files and the folder are in. Defaults to ${main.e}.`),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        return text(await addToFolder(args.account ? find(args.account) : main, args.ids, args.folder_id, args.how));
      } catch (e) {
        return failure(e);
      }
    }
  );

  const two = accounts.length === 2;
  server.registerTool(
    "transfer_files",
    {
      title: "Move files to another account",
      description:
        "Moves files and folders (with everything inside) from one linked account to another by transferring ownership: " +
        "the sending account requests it and the receiving account accepts it in the same step, so nothing else has to be done. " +
        "This frees the space in the sending account. Confirm with the person first. Big jobs run in steps: while done is false, " +
        "call again with only continue_token. Safe to repeat: items already moved are skipped.",
      inputSchema: {
        ids: z.array(z.string()).max(500).optional().describe("File and folder IDs from find_files. Not needed with continue_token."),
        from_account: emailArg(`Account the files move out of (the one being freed). Defaults to ${main.e}.`),
        to_account: emailArg(
          two
            ? "Account that receives the files. Defaults to the other linked account."
            : "Account that receives the files. Required: ask the person if they haven't said."
        ),
        continue_token: z.string().optional().describe("From a previous call that returned done: false. Remembers both accounts."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        let from: Account | undefined;
        let to: Account | undefined;
        if (!args.continue_token) {
          from = args.from_account ? find(args.from_account) : main;
          if (args.to_account) to = find(args.to_account);
          else if (two) to = accounts.find((x) => x.e !== from!.e);
          else {
            const options = accounts.filter((x) => x.e !== from!.e).map((x) => x.e).join(", ");
            throw new Error(`Which account should receive the files? Pass to_account: one of ${options}. get_accounts shows which has the most room.`);
          }
        }
        const prev = args.continue_token ? unpackCursor<TransferState>(args.continue_token, "transfer") : undefined;
        const { state, ...res } = await transfer(accounts, { ids: args.ids, from, to, state: prev, budgetMs: TRANSFER_BUDGET_MS });
        return text(state ? { ...res, continue_token: packCursor(state) } : res);
      } catch (e) {
        return failure(e);
      }
    }
  );

  /* ---------------------------- Duplicates ---------------------------- */

  server.registerTool(
    "find_duplicates",
    {
      title: "Find duplicate files",
      description:
        "Finds files stored more than once, by their content (not their name), within one account and across every linked account: " +
        "the same photo, video or document uploaded twice, or kept in two accounts. Checks the biggest files first and returns sets " +
        "biggest saving first, each with every copy (account, folder, date) and a suggested copy to keep, plus the space removing the " +
        "extra copies would free in each account. Google Docs, Sheets and Slides aren't compared (Google gives them no checksum).",
      inputSchema: {
        account: emailArg("Only this account. Leave out to check every linked account, which also finds copies across accounts."),
        min_size_mb: z.number().min(0).default(1).describe("Ignore files smaller than this, in MB. 0 = every file."),
        across_accounts_only: z.boolean().default(false).describe("Only sets with copies in more than one account."),
        limit: z.number().int().min(1).max(100).default(25).describe("Most sets to return, biggest saving first."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        const targets = args.account ? [find(args.account)] : accounts;
        // Suggest keeping copies in the accounts with the most free space.
        const room = await Promise.all(
          targets.map(async (a) => ({ e: a.e, free: await storage(a).then((s) => s.bytes.free ?? Infinity, () => -1) }))
        );
        const roomOrder = room.sort((x, y) => y.free - x.free).map((x) => x.e);
        const scan = await findDuplicates(targets, { minBytes: Math.round(args.min_size_mb * 1024 * 1024), budgetMs: DUPES_BUDGET_MS, roomOrder });
        const sets = args.across_accounts_only ? scan.groups.filter((g) => g.across_accounts) : scan.groups;
        const shown = sets.slice(0, args.limit);
        await nameFolders(targets, shown.flatMap((g) => g.files), 8_000);
        return text({
          message: scan.message,
          done: scan.done,
          checked_files: scan.checked,
          complete_down_to: scan.complete_down_to,
          sets: scan.sets,
          extra_copies: scan.extra_copies,
          frees: scan.frees,
          by_account: scan.by_account.map(({ frees_bytes, ...a }) => a),
          ...(sets.length > shown.length ? { more_sets: sets.length - shown.length } : {}),
          duplicates: shown.map((g) => ({
            name: g.name,
            size: g.size,
            copies: g.copies,
            frees: g.frees,
            across_accounts: g.across_accounts,
            suggested_keep: g.keep,
            files: g.files.map((f) => ({
              id: f.id,
              name: f.name,
              account: f.account,
              ...(f.folder ? { folder: f.folder } : {}),
              created: f.created.slice(0, 10),
              ...(f.shared ? { shared_with_others: true } : {}),
              link: f.link,
            })),
          })),
          note: scan.done
            ? "Pass each set to remove_duplicates as keep (one copy) and remove (the rest), after the person agrees."
            : `Not every file was checked in time: every file over ${scan.complete_down_to} was. Call again with a higher min_size_mb, or use the web app's Duplicates tab for a full check.`,
        });
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "remove_duplicates",
    {
      title: "Move extra copies to the Trash",
      description:
        "Moves the extra copies of duplicate files (from find_duplicates) to Drive's Trash, keeping one copy of each. For every set, " +
        "it first checks that the kept copy still exists with the same content, and skips any copy that changed since. Never deletes " +
        "for good: Drive keeps the Trash for 30 days, and the space frees once it's emptied. Confirm with the person first. " +
        "While done is false, call again with only continue_token.",
      inputSchema: {
        sets: z
          .array(
            z.object({
              keep: z.object({ id: z.string(), account: z.string() }).describe("The copy to keep."),
              remove: z.array(z.object({ id: z.string(), account: z.string() })).min(1).describe("The copies to move to the Trash."),
            })
          )
          .max(200)
          .optional()
          .describe("One entry per duplicate set. Not needed with continue_token."),
        continue_token: z.string().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        let prev: RemoveResult | undefined;
        if (args.continue_token) prev = unpackCursor<RemoveResult & { k: string }>(args.continue_token, "dupes");
        else if (!args.sets?.length) throw new Error("Pass sets (from find_duplicates), or continue_token.");
        for (const g of args.sets || []) {
          find(g.keep.account);
          g.remove.forEach((r) => find(r.account));
          if (g.remove.some((r) => r.id === g.keep.id)) throw new Error(`A set lists ${g.keep.id} as both kept and removed. Keep one copy of every file.`);
        }
        const res = await removeDuplicates(accounts, args.sets || [], { budgetMs: DUPES_BUDGET_MS, prev });
        const { remaining, ...rest } = res;
        return text({
          ...rest,
          trash: res.accounts.map((e) => ({ account: e, link: driveTrashUrl(e) })),
          ...(res.done ? {} : { continue_token: packCursor({ ...res, k: "dupes" }) }),
        });
      } catch (e) {
        return failure(e);
      }
    }
  );

  /* --------------------------- Auto-balancing --------------------------- */

  server.registerTool(
    "auto_balance_settings",
    {
      title: "Auto-balance settings",
      description:
        `Reads or changes auto-balancing for the main account (${main.e}): keep it under a storage limit by handing files over to the other ` +
        "linked accounts, the one with the most room first. Call with no arguments to read the settings. Pass any setting to change it " +
        "(turning it on starts the clock for \"new files\"). Returns the settings, a plain description, and the prompt for a daily scheduled task.",
      inputSchema: {
        on: z.boolean().optional(),
        keep_below_percent: z.number().int().min(30).max(95).optional().describe("Keep the main account under this % of its storage. Default 80."),
        receiver_max_percent: z.number().int().min(30).max(98).optional().describe("Never fill another account past this %. Default 90."),
        what: z.enum(["new", "any"]).optional().describe("new: only files added since balancing was turned on, biggest first (default). any: any file, untouched longest first."),
        kinds: z.enum(["all", "media"]).optional().describe("all files (default), or media = photos and videos only."),
        min_size_mb: z.number().min(0).max(10000).optional().describe("Skip files smaller than this. Default 1."),
        mode: z.enum(["ask", "auto"]).optional().describe("ask: propose and wait for a yes (default). auto: the daily check moves files straight away."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        if (accounts.length < 2) throw new Error("Auto-balancing needs a second linked account to move files to. Reconnect Offload and add one.");
        const changes = {
          ...(args.on !== undefined ? { on: args.on } : {}),
          ...(args.keep_below_percent !== undefined ? { keepBelow: args.keep_below_percent } : {}),
          ...(args.receiver_max_percent !== undefined ? { receiverMax: args.receiver_max_percent } : {}),
          ...(args.what ? { what: args.what } : {}),
          ...(args.kinds ? { kinds: args.kinds } : {}),
          ...(args.min_size_mb !== undefined ? { minMb: args.min_size_mb } : {}),
          ...(args.mode ? { mode: args.mode } : {}),
        };
        const changed = Object.keys(changes).length > 0;
        const st = changed ? await saveSettings(main, changes) : await readSettings(main);
        return text({
          message: (changed ? "Saved. " : "") + describeSettings(st, main.e),
          main_account: main.e,
          settings: {
            on: st.on,
            keep_below_percent: st.keepBelow,
            receiver_max_percent: st.receiverMax,
            what: st.what,
            kinds: st.kinds,
            min_size_mb: st.minMb,
            mode: st.mode,
            new_files_since: st.since || null,
          },
          ...(st.last ? { last_balance: { at: st.last.at, files: st.last.files, size: human(st.last.bytes), to: st.last.to } } : {}),
          ...(st.on
            ? {
                daily_check: {
                  prompt: BALANCE_DAILY_PROMPT,
                  note: "Offload can't run on a schedule by itself. Set this up as a daily scheduled task in this app if it has them. The Offload web app also checks when it's opened, and the Telegram bot checks daily.",
                },
              }
            : {}),
        });
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "balance_accounts",
    {
      title: "Balance the main account",
      description:
        "Checks the main account against the auto-balance settings and works out which files to hand over to which account to get it back " +
        "under its limit (move=false, the default: nothing changes). With move=true it moves them, after the person said yes, or in the daily " +
        "check when the settings' mode is auto. Moved files stay in the same folders in the main account's Drive; only ownership, and so the " +
        "storage, changes. While done is false, call again with only continue_token.",
      inputSchema: {
        move: z.boolean().default(false).describe("Actually move the files. Without it, only the plan is returned."),
        continue_token: z.string().optional().describe("From a previous call with move=true that returned done: false."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        if (accounts.length < 2) throw new Error("Balancing needs a second linked account to move files to. Reconnect Offload and add one.");
        const start = Date.now();
        let st: BalanceState;
        if (args.continue_token) st = unpackCursor<BalanceState>(args.continue_token, "balance");
        else {
          const settings = await readSettings(main);
          const plan = await planBalance(accounts, settings, 15_000);
          const planView = {
            needed: plan.needed,
            main_percent: plan.main_percent,
            keep_below_percent: plan.keep_below,
            main_percent_after: plan.main_percent_after,
            files: plan.files,
            total: plan.total,
            by_account: plan.by_account.map(({ bytes, ...a }) => a),
            settings_on: settings.on,
            mode: settings.mode,
          };
          if (!args.move || !plan.needed) {
            return text({
              message: plan.message + (settings.on ? "" : " (Auto-balancing is switched off; this is what it would do with the current settings.)"),
              ...planView,
              moves: plan.moves.slice(0, 50).map((m) => ({ name: m.name, size: m.size, to: m.to })),
              ...(plan.moves.length > 50 ? { more_moves: plan.moves.length - 50 } : {}),
              ...(plan.needed ? { next: "If the person agrees (or the settings' mode is auto in the daily check), call balance_accounts with move=true." } : {}),
            });
          }
          st = startBalance(plan);
        }
        const res = await runBalance(accounts, st, { budgetMs: Math.max(5_000, BALANCE_BUDGET_MS - (Date.now() - start)) });
        const { state, ...rest } = res;
        return text(state ? { ...rest, continue_token: packCursor(state) } : rest);
      } catch (e) {
        return failure(e);
      }
    }
  );

  /* ------------------------------ Photos ------------------------------ */

  const indexOf = (email: string) => accounts.indexOf(find(email));
  const token = (a: Account, _scope?: string, force?: boolean) => accessToken(a, !!force);
  const openPick = (t: string) => unpackCursor<PickToken>(t, "pick");
  const previewContent = (data: object, previews: Preview[]) => ({
    content: [
      { type: "text" as const, text: JSON.stringify(data, null, 2) },
      ...previews.map((p) => ({ type: "image" as const, data: p.data, mimeType: p.mime })),
    ],
  });

  server.registerTool(
    "photo_timeline",
    {
      title: "Photo and video timeline (Google Drive)",
      description:
        "Counts every photo and video stored in Google Drive, by year and by month (when each was taken, or else added): photos, videos, " +
        "space used, total video length, the cameras used, the busiest month and year, and a split by account. Leave account out to " +
        "cover every linked account. With group_by=month, each month comes with preview_ids for show_photos. Big libraries run in steps: " +
        "while done is false, call again with only continue_token. For the Google Photos library, use pick_google_photos instead.",
      inputSchema: {
        account: emailArg("Only this account. Leave out for all of them."),
        group_by: z.enum(["month", "year"]).default("month").describe("month also includes the year totals."),
        continue_token: z.string().optional().describe("From a previous call that returned done: false."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        const prev = args.continue_token ? unpackCursor<DriveTimelineState & { g: "month" | "year"; ts: number[] }>(args.continue_token, "dtl") : undefined;
        const targets = prev?.ts || (args.account ? [indexOf(args.account)] : accounts.map((_, i) => i));
        const group_by = prev?.g || args.group_by;
        const st = await driveTimeline(accounts, targets, prev, PHOTOS_BUDGET_MS);
        const res = driveTimelineResult(st, accounts, targets, group_by);
        return text(res.done ? res : { ...res, continue_token: packCursor({ ...st, g: group_by, ts: targets }) });
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "pick_google_photos",
    {
      title: "Pick photos from Google Photos",
      description:
        "Starts choosing photos from an account's Google Photos library. Google only lets apps see photos the person picks, so this " +
        "returns a picker_url: give it to the person as a link to open (in a browser signed in to that account), choose photos and videos " +
        "(up to 2,000) and press Done. Then wait for them to say they're done and call picked_photos with the photos_session.",
      inputSchema: {
        account: emailArg(`Whose Google Photos to pick from. Defaults to ${main.e}.`),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        const idx = args.account ? indexOf(args.account) : 0;
        const { token: t, url } = await startPick(accounts, idx);
        return photosText(
          {
            message: `Open this link to choose photos from ${accounts[idx].e}'s Google Photos, then press Done and tell me: ${url}`,
            picker_url: url,
            account: accounts[idx].e,
            photos_session: packCursor(t),
            note: "Ask the person to say when they've finished picking, then call picked_photos. The link works for a limited time.",
          },
          accounts[idx].e
        );
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "picked_photos",
    {
      title: "Timeline of picked Google Photos",
      description:
        "After the person has picked photos with pick_google_photos: a timeline of what they picked, by year and by month (photos, videos, " +
        "cameras, busiest month and year). If they haven't pressed Done yet, it says so: ask them to finish rather than calling again straight away.",
      inputSchema: {
        photos_session: z.string().describe("From pick_google_photos."),
        group_by: z.enum(["month", "year"]).default("month"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        const t = openPick(args.photos_session);
        const r = await picked(accounts, t);
        if (!r.ready) {
          return photosText(
            {
              message: `Nothing picked yet: open the link from pick_google_photos, choose photos in ${accounts[t.a].e}'s Google Photos and press Done, then tell me.`,
              ready: false,
            },
            accounts[t.a].e
          );
        }
        return photosText({ ready: true, ...pickedResult(r.items, accounts, t.a, args.group_by) }, accounts[t.a].e);
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "show_photos",
    {
      title: "Show photos",
      description:
        `Shows up to ${MAX_PREVIEWS} small previews in the chat, as images you can see and describe. Either pass ids (Drive photos or videos: ` +
        "preview_ids from photo_timeline, or IDs from find_files with kind=media), or a photos_session from pick_google_photos with an " +
        "optional period (a year like 2019 or a month like 2019-07). Videos show a still frame. size=large shows up to " +
        `${MAX_LARGE_PREVIEWS} bigger previews (${LARGE_PREVIEW_PX}px), for comparing faces when telling people apart across photos.`,
      inputSchema: {
        ids: z.array(z.string()).max(MAX_PREVIEWS).optional().describe("Drive file IDs."),
        photos_session: z.string().optional().describe("From pick_google_photos, for picked Google Photos."),
        period: z
          .string()
          .regex(/^\d{4}(-\d{2})?$/)
          .optional()
          .describe("With photos_session: only items taken in this year (2019) or month (2019-07)."),
        limit: z.number().int().min(1).max(MAX_PREVIEWS).default(8),
        offset: z.number().int().min(0).default(0).describe("With photos_session: skip this many, to see the next ones."),
        size: z
          .enum(["small", "large"])
          .default("small")
          .describe(`small = an overview; large = bigger previews (at most ${MAX_LARGE_PREVIEWS} per call) for matching faces across photos.`),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        const large = args.size === "large";
        const px = large ? LARGE_PREVIEW_PX : undefined;
        if (args.photos_session) {
          const t = openPick(args.photos_session);
          const r = await picked(accounts, t);
          if (!r.ready) return photosText({ message: "Nothing picked yet: ask the person to finish picking and press Done.", ready: false }, accounts[t.a].e);
          const match = inPeriod(r.items, args.period);
          const slice = match.slice(args.offset, args.offset + Math.min(args.limit, large ? MAX_LARGE_PREVIEWS : args.limit));
          const previews = await pickedPreviews(accounts[t.a], slice, token, slice.map((it) => r.items.indexOf(it) + 1), px);
          const shown = args.offset + slice.length;
          const message = !match.length
            ? `No picked photos ${args.period ? `from ${args.period}` : ""}.`.replace(" .", ".")
            : `Showing ${count(previews.length, "preview")} of ${count(match.length, "picked item")}` +
              (args.period ? ` from ${args.period}` : "") + (shown < match.length ? `; pass offset ${shown} for the next ones.` : ".");
          return previewContent(
            withPhotosNote(
              {
                message,
                previews: previews.map((p) => ({ item: p.item, name: p.name, taken: p.taken, video: p.video })),
                note: "item is each one's number in the whole pick, in the same order as the images. copy_google_photos takes these numbers as items.",
                ...(shown < match.length ? { next_offset: shown } : {}),
              },
              accounts[t.a].e
            ),
            previews
          );
        }
        if (!args.ids?.length) throw new Error("Pass ids (Drive file IDs) or a photos_session.");
        const { previews, missing } = await drivePreviews(accounts, args.ids.slice(0, Math.min(args.limit, large ? MAX_LARGE_PREVIEWS : args.limit)), (a) => token(a), px);
        const message =
          `Showing ${count(previews.length, "preview")}.` +
          (missing.length ? ` ${count(missing.length, "item")} had no preview or couldn't be found.` : "");
        return previewContent(
          { message, previews: previews.map((p, i) => ({ n: i + 1, name: p.name, taken: p.taken, account: p.account, video: p.video })) },
          previews
        );
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "copy_google_photos",
    {
      title: "Copy picked Google Photos to another account",
      description:
        "Copies photos and videos picked with pick_google_photos (all of them, or only the item numbers in items) in original quality into " +
        "another linked account: into its Google Photos (to=photos), in an album, or into its Google Drive (to=drive), in a folder. " +
        "Album: album_id (from create_photos_album), album_title (makes a new one with that name), or by default a new album " +
        "\"Copied from <account>\". Folder: folder_id, or by default a new folder \"Copied from <account> (Google Photos)\". " +
        "Google Photos has no ownership transfer, so this is a copy: the originals stay until the person deletes them, and the copies use the " +
        "receiving account's storage. Each call returns copies: the new items' ids by item number, for add_to_photos_album or add_to_drive_folder. " +
        "Confirm with the person first. Big jobs run in steps: while done is false, call again with only continue_token.",
      inputSchema: {
        photos_session: z.string().optional().describe("From pick_google_photos. Not needed with continue_token."),
        items: z
          .array(z.number().int().min(1))
          .max(2000)
          .optional()
          .describe("Only these item numbers (from show_photos). Leave out to copy everything picked."),
        to: z.enum(["photos", "drive"]).default("photos").describe("photos = the receiving account's Google Photos; drive = its Google Drive."),
        to_account: emailArg(
          two
            ? "Account that receives the copies. Defaults to the other linked account. With to=drive it can be the same account."
            : "Account that receives the copies. Required: ask the person if they haven't said. With to=drive it can be the same account."
        ),
        album_id: z.string().optional().describe("to=photos: an album Offload made in the receiving account (create_photos_album)."),
        album_title: z.string().min(1).max(500).optional().describe("to=photos: make a new album with this name for the copies."),
        folder_id: z.string().optional().describe("to=drive: the folder in the receiving account's Drive to put the copies in."),
        continue_token: z.string().optional().describe("From a previous call that returned done: false."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (args) => {
      try {
        let st: CopyState;
        if (args.continue_token) st = unpackCursor<CopyState>(args.continue_token, "pcopy");
        else {
          if (!args.photos_session) throw new Error("Pass the photos_session from pick_google_photos.");
          const toDrive = args.to === "drive";
          if (!toDrive && args.folder_id) throw new Error("folder_id is for to=drive. For Google Photos, pass album_id or album_title.");
          if (toDrive && (args.album_id || args.album_title)) throw new Error("Albums are for to=photos. For Drive, pass folder_id.");
          if (args.album_id && args.album_title) throw new Error("Pass album_id (an album Offload made) or album_title (a new album), not both.");
          const t = openPick(args.photos_session);
          let to: number;
          if (args.to_account) to = indexOf(args.to_account);
          else if (two) to = t.a === 0 ? 1 : 0;
          else {
            const options = accounts.filter((_, i) => toDrive || i !== t.a).map((x) => x.e).join(", ");
            throw new Error(`Which account should receive the copies? Pass to_account: one of ${options}. get_accounts shows which has the most room.`);
          }
          if (to === t.a && !toDrive) throw new Error("Pick a different account to copy to: that's the one the photos are in.");
          const r = await picked(accounts, t);
          if (!r.ready) return photosText({ message: "Nothing picked yet: ask the person to finish picking and press Done.", done: false }, accounts[t.a].e);
          let pick: number[] | null = null;
          if (args.items?.length) {
            const outside = args.items.filter((n) => n > r.items.length);
            if (outside.length) {
              throw new Error(`There ${r.items.length === 1 ? "is 1 picked item" : `are ${r.items.length} picked items`}, so ${listing(outside.map(String))} ${outside.length === 1 ? "isn't one" : "aren't"}. show_photos lists the item numbers.`);
            }
            pick = [...new Set(args.items)].map((n) => n - 1);
          }
          let folder: CopyState["folder"] = null;
          if (toDrive && args.folder_id) {
            const f = await folderIn(accounts[to], args.folder_id);
            folder = { id: f.id, name: f.name, link: f.id === "root" ? "https://drive.google.com/drive/my-drive" : `https://drive.google.com/drive/folders/${f.id}` };
          }
          st = {
            k: "pcopy",
            a: t.a,
            to,
            id: t.id,
            dest: toDrive ? "drive" : "photos",
            pick,
            next: 0,
            open: [],
            album: args.album_id ? { id: args.album_id.trim(), url: "", own: true } : null,
            ...(args.album_title ? { albumTitle: args.album_title.replace(/\s+/g, " ").trim() } : {}),
            folder,
            total: pick ? pick.length : r.items.length,
            copied: 0,
            failed: 0,
            bytes: 0,
            errors: [],
          };
        }
        const { done, message, made } = await copyPickedServer(accounts, st, PHOTOS_BUDGET_MS, token);
        const res = copyResult(st, accounts, done, message, made);
        return photosText(done ? res : { ...res, continue_token: packCursor(st) }, accounts[st.a].e);
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "create_photos_album",
    {
      title: "Make an empty Google Photos album",
      description:
        "Makes an empty album in one linked account's Google Photos. Returns its album_id and link. Offload can fill it with photos it " +
        "copies into that account (copy_google_photos with album_id, or add_to_photos_album for copies it already made). Google doesn't " +
        "let Offload add photos that were already in the account: the person adds those in Google Photos.",
      inputSchema: {
        title: z.string().min(1).max(500).describe("The new album's name."),
        account: emailArg(`Account whose Google Photos gets the album. Defaults to ${main.e}.`),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (args) => {
      try {
        const acct = args.account ? find(args.account) : main;
        return photosText(await createAlbum(acct, args.title), acct.e);
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "add_to_photos_album",
    {
      title: "Add copied photos to another album",
      description:
        "Adds photos and videos Offload copied (the ids in copy_google_photos's copies) to an album Offload made (album_id from " +
        "create_photos_album or copy_google_photos), in the same account's Google Photos. The same copy can be in many albums and uses no " +
        "extra storage, so use this instead of copying a photo again. Google doesn't allow it for photos or albums Offload didn't make.",
      inputSchema: {
        album_id: z.string().describe("An album Offload made in this account."),
        media_item_ids: z.array(z.string()).min(1).max(500).describe("ids from copy_google_photos's copies."),
        account: emailArg("Account whose Google Photos the album and the copies are in (copy_google_photos's to)."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        const acct = args.account ? find(args.account) : null;
        if (!acct) throw new Error("Which account's Google Photos is the album in? Pass account (the to account from copy_google_photos).");
        return photosText(await addToAlbum(acct, args.album_id.trim(), args.media_item_ids), acct.e);
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "sort_photos",
    {
      title: "Sort picked Google Photos into albums or folders",
      description:
        "Sorts photos picked with pick_google_photos into groups you and the person agreed (for example one per person in them), in another " +
        "linked account: an album per group in its Google Photos (to=photos), a folder per group in its Google Drive (to=drive, inside one " +
        "parent folder), or both. Each photo is copied once and filed into every group it's in, so a photo in several groups uses its storage " +
        "once. Also makes an album (or the parent folder) called title holding every sorted photo. Groups are item numbers from show_photos; " +
        "Offload doesn't recognise faces itself. When sorting by person, each group is one person across every day in the pick (matched by face, " +
        "not clothes). Confirm the groups and the account with the person first. The result lists copies (item → media item id), which " +
        "add_to_photos_album can file into more albums later without copying again. Big jobs run in steps: while done " +
        "is false, call again with only continue_token.",
      inputSchema: {
        photos_session: z.string().optional().describe("From pick_google_photos. Not needed with continue_token."),
        groups: z
          .array(
            z.object({
              name: z.string().min(1).max(200).describe("The album or folder name, e.g. \"Person 1\" or a name the person gave."),
              items: z.array(z.number().int().min(1)).min(1).max(2000).describe("Item numbers (from show_photos) of the photos in this group."),
            })
          )
          .min(1)
          .max(MAX_GROUPS)
          .optional()
          .describe("One entry per album or folder. A photo can be in several groups. Not needed with continue_token."),
        to: z.enum(["photos", "drive", "both"]).default("photos").describe("photos = albums in Google Photos; drive = folders in Google Drive; both."),
        to_account: emailArg(
          two
            ? "Account that receives the sorted copies. Defaults to the other linked account. With to=drive it can be the same account."
            : "Account that receives the sorted copies. Required: ask the person if they haven't said. With to=drive it can be the same account."
        ),
        title: z.string().min(1).max(255).optional().describe("Name for the album of all sorted photos and the parent Drive folder. Defaults to \"Sorted from <account>\"."),
        parent_id: z.string().optional().describe("to=drive or both: a folder in the receiving account's Drive to make the parent folder in. Defaults to My Drive."),
        continue_token: z.string().optional().describe("From a previous call that returned done: false."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (args) => {
      try {
        let st: SortState;
        if (args.continue_token) st = unpackCursor<SortState>(args.continue_token, "psort");
        else {
          if (!args.photos_session) throw new Error("Pass the photos_session from pick_google_photos.");
          if (!args.groups?.length) throw new Error("Pass groups: a name and item numbers for each album or folder.");
          const t = openPick(args.photos_session);
          const dests: ("photos" | "drive")[] = args.to === "both" ? ["photos", "drive"] : [args.to];
          let to: number;
          if (args.to_account) to = indexOf(args.to_account);
          else if (two) to = t.a === 0 ? 1 : 0;
          else {
            const options = accounts.filter((_, i) => i !== t.a).map((x) => x.e).join(", ");
            throw new Error(`Which account should receive the sorted copies? Pass to_account: one of ${options}.`);
          }
          const s = await startSort(accounts, t, { to, dests, groups: args.groups, title: args.title, parentId: args.parent_id });
          if (!s.ready) return photosText({ message: "Nothing picked yet: ask the person to finish picking and press Done.", done: false }, accounts[t.a].e);
          st = s.st;
        }
        const done = await runSort(accounts, st, PHOTOS_BUDGET_MS, token);
        const res = sortResult(st, accounts, done);
        return photosText(done ? res : { ...res, continue_token: packCursor(st) }, accounts[st.a].e);
      } catch (e) {
        return failure(e);
      }
    }
  );

  /* ------------------------------ Sharing ------------------------------ */

  server.registerTool(
    "find_contacts",
    {
      title: "Look someone up in Google Contacts",
      description:
        "Finds the email address of someone the person wants to share with, by name (or part of an email), in the saved contacts and " +
        "\"Other contacts\" (people they've emailed) of every linked account that allowed it. Read-only: only names and email addresses. " +
        "Show the matches and let the person pick the right one before sharing; never pick for them when there's more than one, and " +
        "never look someone up from a face: only names the person said.",
      inputSchema: {
        query: z.string().min(1).max(100).describe("A name the person gave, e.g. \"Riya\", or part of an email address."),
        account: emailArg("Only search this account's contacts. Leave out to search every linked account that allowed it."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        return text(await findContacts(args.account ? [find(args.account)] : accounts, args.query));
      } catch (e) {
        return failure(e);
      }
    }
  );

  server.registerTool(
    "share_drive_folder",
    {
      title: "Share a Drive folder",
      description:
        "Shares a folder in a linked account's Drive (for example one sort_photos made for a person) with people by email (from " +
        "find_contacts or typed by the person), and/or turns on 'anyone with the link'. access=view (default) or comment; never edit. " +
        "With notify (default), Google emails each person a link, with an optional message. Files the folder's shortcuts point to are shared " +
        "too (quietly), so the shortcuts open. Always confirm first, naming the folder, every email address, the access and whether Google " +
        "will email them. Google Photos albums can't be shared this way: the person shares those in Google Photos. Big folders run in steps: " +
        "while done is false, call again with only continue_token.",
      inputSchema: {
        folder_id: z.string().optional().describe("The folder to share (from sort_photos, create_drive_folder or find_files). Not needed with continue_token."),
        account: emailArg(`Account whose Drive the folder is in (sort_photos's to). Defaults to ${main.e}.`),
        emails: z.array(z.string()).max(MAX_SHARE_EMAILS).optional().describe("Who to share with: email addresses the person confirmed."),
        anyone_with_link: z.boolean().default(false).describe("Also let anyone with the link open it (not searchable). Returns the link."),
        access: z.enum(["view", "comment"]).default("view"),
        notify: z.boolean().default(true).describe("Have Google email each person a link. Needed for addresses without a Google account."),
        message: z.string().max(1000).optional().describe("A short note for Google's email, in the person's own words."),
        continue_token: z.string().optional().describe("From a previous call that returned done: false."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => {
      try {
        let st: ShareState;
        if (args.continue_token) st = unpackCursor<ShareState>(args.continue_token, "dshare");
        else {
          if (!args.folder_id) throw new Error("Pass folder_id: the Drive folder to share.");
          const a = args.account ? indexOf(args.account) : 0;
          st = await startShare(accounts, a, {
            folderId: args.folder_id.trim(),
            emails: args.emails || [],
            anyone: args.anyone_with_link,
            access: args.access,
            notify: args.notify,
            note: args.message,
          });
        }
        const done = await runShare(accounts, st, SHARE_BUDGET_MS);
        const res = shareResult(st, accounts, done);
        return text(done ? res : { ...res, continue_token: packCursor(st) });
      } catch (e) {
        return failure(e);
      }
    }
  );

  /* ---------------------- Watching for new events ---------------------- */

  server.registerTool(
    "check_new_photos",
    {
      title: "Check for a new event in Google Photos",
      description:
        "Remembers each linked account's Google Photos storage (with Gmail: Google reports them together) and says whether it grew by " +
        "threshold_mb (100 MB by default) or more since about a day ago. A jump that size means a new event: a trip, a wedding, a party. " +
        "The first call starts watching and only remembers today's figure. Made for a daily scheduled task in the AI app, and for \"any new photos?\". " +
        "When it reports an open event, ask the person whether to send that event's photos to the people in them, then follow the event plan " +
        "in the instructions. Pass resolve=sent once the photos are shared, or resolve=skipped if the person says no, so it isn't raised again; stop=true stops watching. " +
        "Offload can't see the photos themselves until the person picks them: only the size and the dates.",
      inputSchema: {
        threshold_mb: z.number().int().min(10).max(100_000).default(100).describe("Growth, in MB, that counts as a new event."),
        account: emailArg("Only check this account. Leave out to check every linked account."),
        resolve: z
          .enum(["sent", "skipped"])
          .optional()
          .describe("Close the open event instead of checking: sent = its photos were shared, skipped = the person said no."),
        stop: z
          .boolean()
          .optional()
          .describe("Stop watching: deletes the note Offload keeps in each account's Drive. Also delete the daily scheduled task if you made one."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (args) => {
      try {
        const targets = args.account ? [find(args.account)] : accounts;
        if (args.stop) {
          const gone = await Promise.all(targets.map(stopWatching));
          const deleted = gone.filter((g) => g.deleted).map((g) => g.email);
          return text({
            message: deleted.length
              ? `Stopped watching ${listing(deleted)}: Offload's note is deleted. Remove the daily scheduled task too, if there is one.`
              : "Offload wasn't watching any of these accounts.",
            stopped: deleted,
          });
        }
        if (args.resolve) {
          const done = await Promise.all(targets.map((a) => resolveEvent(a, args.resolve!)));
          const closed = done.filter((d) => d.closed);
          const how = args.resolve === "sent" ? "Marked as sent" : "Okay, I'll leave it";
          const message = closed.length
            ? `${how}: ${listing(closed.map((d) => `the ${d.added} event in ${d.email}`))}. The daily check carries on and only speaks up for the next one.`
            : "There was no open event to close.";
          return text({ message, closed });
        }

        const settled = await Promise.allSettled(targets.map((a) => checkAccount(a, args.threshold_mb)));
        const checks = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
        const problems = settled.flatMap((s, i) =>
          s.status === "rejected" ? [{ email: targets[i].e, error: s.reason instanceof Error ? s.reason.message : String(s.reason) }] : []
        );
        if (!checks.length && problems.length) throw new Error(problems.map((p) => p.error).join(" "));

        const open = checks.filter((c) => c.event?.status === "open");
        const started = checks.filter((c) => c.started);
        const parts: string[] = [];
        if (open.length) {
          parts.push(...open.map(eventSentence));
          parts.push(
            open.length === 1
              ? "Want to send these photos to the people in them? I'd have you pick them in Google Photos, group them by person, make a Drive folder for each person named after them, and share each folder with them. Nothing happens until you say yes."
              : "Want to send these photos to the people in them? Say which event to start with: I'd have you pick its photos in Google Photos, group them by person, make a Drive folder for each person named after them, and share each folder with them."
          );
        } else if (started.length === checks.length) {
          parts.push(
            `Watching started: I'll remember the Google Photos storage of ${listing(started.map((c) => `${c.email} (${c.photos_and_gmail_now})`))} ` +
              `and flag a new event when it grows by ${args.threshold_mb} MB or more in a day.`
          );
        } else {
          const watched = checks.filter((c) => !c.started);
          parts.push(
            `No new event: ${listing(watched.map((c) => `${c.email} grew ${c.grown_since_baseline}`))} since the last baseline ` +
              `(an event is ${args.threshold_mb} MB or more in about a day).`
          );
          if (started.length) parts.push(`Started watching ${listing(started.map((c) => c.email))}.`);
        }
        if (problems.length) parts.push(...problems.map((p) => p.error));

        return text({
          message: parts.join(" "),
          new_event: open.length > 0,
          events: open.map((c) => ({
            account: c.email,
            added: c.event!.added,
            from: c.event!.from_date,
            to: c.event!.to_date,
            new_since_last_check: c.event!.new_since_last_check,
            pick_hint: pickHint(c),
          })),
          accounts: checks.map(({ event, ...c }) => ({ ...c, last_event: event ? { status: event.status, added: event.added, from: event.from_date, to: event.to_date } : null })),
          ...(problems.length ? { problems } : {}),
          daily_check: {
            note:
              "Offload can't run on a schedule by itself. For a daily check, set up a daily scheduled task in this AI app with this prompt; " +
              "without one, the person can ask \"any new photos?\" any time.",
            prompt: DAILY_CHECK_PROMPT,
          },
          note: "Google reports Google Photos and Gmail storage together and can take a few hours to update it. Offload remembers only these sizes and dates, in a private note in each account's Drive.",
        });
      } catch (e) {
        return failure(e);
      }
    }
  );

  /* ------------------------- Starter prompts ------------------------- */
  // Shown by AI apps that list a connector's prompts (often as slash commands or in a + menu): the popular things to do.

  const starter = (name: string, title: string, description: string, ask: string) =>
    server.registerPrompt(name, { title, description }, () => ({
      messages: [{ role: "user" as const, content: { type: "text" as const, text: ask } }],
    }));

  starter(
    "free_up_space",
    "Free up space",
    "Find the biggest files in your fullest Google account and move them to the one with the most room.",
    "Use Offload to show the storage of my linked Google accounts, then find the biggest files in the fullest one and suggest what to move to the account with the most room. Ask me before moving anything."
  );
  starter(
    "find_a_file",
    "Find a file",
    "Search every linked Google account at once and say which one a file is in.",
    "Use Offload to help me find a file across all my linked Google accounts. Ask me what I'm looking for."
  );
  starter(
    "photo_timeline",
    "Photo timeline",
    "See how many photos and videos are in your Drive, year by year and month by month.",
    "Use Offload to show a timeline of the photos and videos in my Google Drive, year by year, and tell me my busiest year and month."
  );
  starter(
    "copy_google_photos",
    "Copy Google Photos to another account",
    "Pick photos in Google Photos and copy them to another of your accounts in original quality.",
    "Use Offload to copy photos from my Google Photos to my other Google account. Start the picker and tell me what to do."
  );
  starter(
    "sort_photos",
    "Sort photos into albums or folders",
    "Pick photos, group them by person, trip or place, and file each group into its own album or Drive folder.",
    "Use Offload to sort photos from my Google Photos into albums (or Drive folders) by group, for example one per person. Start the picker, then show me the groups you see before making anything."
  );

  starter(
    "find_duplicates",
    "Find duplicates",
    "Find files stored more than once, in one account or across your accounts, and free the space the extra copies use.",
    "Use Offload to find duplicate files across all my linked Google accounts. Show me the biggest sets and which copy you'd keep, and ask me before removing anything."
  );

  starter(
    "auto_balance",
    "Auto-balance my accounts",
    "Keep your main Google account under a limit, say 80%, by handing new files over to your other accounts, checked once a day.",
    "Use Offload to set up auto-balancing for my main Google account. Show me my storage, suggest settings, and ask me before saving them. Then set up the daily check if you can."
  );

  starter(
    "watch_new_photos",
    "Watch for new events",
    "Check every day whether Google Photos grew by 100 MB or more, and offer to send that event's photos to the people in them.",
    "Use Offload's check_new_photos to start watching my Google Photos for new events. Then set up a daily scheduled task that runs its daily check, if you can; if you can't, tell me how to check myself."
  );

  return server;
}
