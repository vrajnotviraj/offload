import { POSTS, TOPICS, type Block, type Post, type Topic } from "@/lib/posts";
import { APP_URL, FAQS, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

/**
 * /llms.txt and /llms-full.txt: plain Markdown descriptions of the site for AI assistants and
 * AI search (ChatGPT, Claude, Perplexity, Gemini). Built from the same posts and FAQs as the
 * pages, so a new post shows up here without anything else to edit.
 */

const TOPIC_NAMES: Record<Topic, string> = {
  Storage: "Google storage",
  Drive: "Google Drive",
  AI: "Offload in AI chat (ChatGPT, Claude)",
  Gmail: "Gmail",
  Photos: "Google Photos",
};

/** Post text uses [links](/path), with "app" meaning the Offload app; make every link absolute. */
function absolute(text: string) {
  return text.replace(/\]\((app|\/[^)]*)\)/g, (_, href: string) => `](${SITE_URL}${href === "app" ? APP_URL : href})`);
}

const postUrl = (p: Post) => `${SITE_URL}/blog/${p.slug}`;

const KEY_FACTS = [
  "Free to use. Nothing to install: it runs in the browser, and there is no sign-up beyond the Google accounts you already have.",
  "Moves Google Drive files and whole folders to another Google account you own by transferring ownership, so they stop counting against the full account. Nothing is deleted and folder structure is kept.",
  "Bulk: pick whole folders, every file over a size, or a screen of photos and videos, and move them in one go instead of one file at a time.",
  "You sign in with all your accounts (2 to 5), so the receiving account accepts each transfer automatically.",
  "Copies Google Photos to another account into an album (Google Photos has no ownership transfer); originals stay until you delete them.",
  `Finds duplicate files in Google Drive, within one account and across all linked accounts (something Google itself doesn't show), by content checksum and size rather than name. It suggests which copy to keep (shared copies first, then the account with the most free space, then the oldest) and moves the extra copies to Drive's Trash after checking the kept copy is still there unchanged; nothing is deleted for good. Google Docs, Sheets and Slides aren't compared. Works in the web app's Duplicates tab and from AI chat. See ${SITE_URL}/blog/find-duplicate-files-google-drive.`,
  `Auto-balancing (opt-in): the person sets a limit for their main account (e.g. 80%), a cap for the others, and which files may move (new files only or any file, all or photos and videos only). When the main account passes the limit, Offload transfers files to the account with the most room until it's 5 points under, either after asking or automatically. Moved files stay in the same folders in the main account, which keeps edit access; only whose storage they count against changes. Settings are kept in a private note in the main account's Drive, shared by the web app, the AI connector and the Telegram bot; it runs when the web app is opened and daily from Telegram or an AI app's scheduled task. See ${SITE_URL}/blog/auto-balance-google-storage-across-accounts.`,
  "Cleans up Gmail in bulk: filters for Promotions, Social, Updates, emails bigger than 10 MB, older than a year, or by words, subject and sender, then moves matches to Trash. Starred and important emails are skipped by default.",
  "Drive files never leave Google, and the developer can't see them. In the web app, sign-in tokens stay in the browser and never reach Offload's server.",
  `Works from AI chat: add ${SITE_URL}/mcp as a custom MCP connector in Claude, ChatGPT (Developer mode), Gemini CLI or another app with remote MCP connectors, then ask in plain words, e.g. "what's taking up space in my Drive?" or "move every video over 500 MB to my other account".`,
  `Useful with free storage offers such as Jio's free Google AI Pro (Gemini Pro) plan, which gives 5 TB (2 TB before Google's April 2026 upgrade) to the one Google account it was claimed on: ${SITE_NAME} moves files from a full main account into that account in bulk. See ${SITE_URL}/blog/jio-free-gemini-pro-2tb-google-storage.`,
  "In AI chat it also covers photos: a month-by-month and year-by-year timeline of every photo and video stored in Google Drive (counts, size, video length, cameras), small previews shown right in the chat, and for the Google Photos library, a timeline, previews and copying to another account for the photos the person picks in Google's picker (Google only lets apps see picked photos, up to 2,000 at a time).",
  `In AI chat it can sort picked Google Photos by person: the AI suggests from previews who is in which photo, the person agrees, and ${SITE_NAME} makes an album or a Google Drive folder per person, copying each photo once (shared albums or Drive shortcuts, so no photo is stored twice). In chat, ${SITE_NAME} itself does no face recognition and keeps no face data. In the web app, picked Google Photos are sorted by tapping: the person tags who's in each photo, then chooses which account gets an album or Drive folder per person. For photos in Google Drive, the web app's Sort by people groups faces on the person's own device (in the browser, nothing uploaded or kept), they name and check the groups and choose which account gets a Drive folder per person. See ${SITE_URL}/blog/sort-google-photos-by-person.`,
  `In AI chat it can share a Drive folder with someone by name: with the optional read-only Google Contacts permissions it looks up names and email addresses in the person's contacts, the person picks the right match, and it shares the folder view-only or with comments (never edit), with Google emailing the link. Google Photos albums can't be shared by apps. See ${SITE_URL}/blog/send-friends-their-trip-photos-google-drive.`,
  `${SITE_NAME} can't delete anything from Google Photos (Google doesn't let apps), so after copying, the person deletes the originals in Google Photos and empties its trash to free the space. See ${SITE_URL}/blog/why-offload-cant-delete-google-photos.`,
  "Made for personal Gmail accounts; most work and school accounts block ownership transfers outside their organisation. Only files you own can be moved.",
];

function header() {
  return [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    `${SITE_NAME} is a free Google storage manager. When a Google account runs out of its free 15 GB, ${SITE_NAME} moves Drive files, folders and photos to another Google account the same person owns, and clears out Gmail in bulk, so the space is shared across accounts instead of paying for more.`,
    "",
    `It works as a web app, and as a connector that turns ChatGPT, Claude and other AI assistants into an AI storage manager for all of a person's Google accounts: the assistant can check each account's storage and what's using it, find files across accounts, measure folders, and move files and folders between accounts, asking before anything changes.`,
    "",
    "## Key facts",
    "",
    ...KEY_FACTS.map((f) => `- ${f}`),
    "",
    "## Main pages",
    "",
    `- [${SITE_NAME} home](${SITE_URL}/): what it does, how it works, and FAQs`,
    `- [Open ${SITE_NAME}](${SITE_URL}${APP_URL}): the web app (Drive transfers, Google Photos copies, Gmail cleanup)`,
    `- [Use ${SITE_NAME} with ChatGPT or Claude](${SITE_URL}/#claude): connector address and setup steps`,
    `- [Blog](${SITE_URL}/blog): guides to freeing up Google storage`,
    `- [Privacy policy](${SITE_URL}/privacy): what ${SITE_NAME} can access and what it keeps`,
  ];
}

export function llmsTxt() {
  const lines = header();
  for (const topic of TOPICS) {
    const posts = POSTS.filter((p) => p.topic === topic);
    if (!posts.length) continue;
    lines.push("", `## Guides: ${TOPIC_NAMES[topic]}`, "");
    for (const p of posts) lines.push(`- [${p.title}](${postUrl(p)}): ${p.description}`);
  }
  lines.push(
    "",
    "## Optional",
    "",
    `- [Full text of every guide and the FAQ](${SITE_URL}/llms-full.txt)`,
    `- [Sitemap](${SITE_URL}/sitemap.xml)`,
  );
  return lines.join("\n") + "\n";
}

function blockToMarkdown(b: Block): string {
  if ("h2" in b) return `### ${b.h2}`;
  if ("p" in b) return absolute(b.p);
  if ("note" in b) return `> ${absolute(b.note)}`;
  if ("chat" in b)
    return b.chat
      .map((m) => `> **${m.who === "you" ? "You" : `AI${m.tool ? ` (used ${m.tool})` : ""}`}:** ${absolute(m.text)}`)
      .join("\n>\n");
  if ("ul" in b) return b.ul.map((i) => `- ${absolute(i)}`).join("\n");
  return b.ol.map((i, n) => `${n + 1}. ${absolute(i)}`).join("\n");
}

export function llmsFullTxt() {
  const lines = header();
  lines.push("", "## Frequently asked questions", "");
  for (const f of FAQS) lines.push(`### ${f.q}`, "", f.a, "");
  lines.push("## Guides");
  for (const p of POSTS) {
    lines.push("", "---", "", `## ${p.title}`, "", `URL: ${postUrl(p)}  `, `Topic: ${TOPIC_NAMES[p.topic]}  `, `Published: ${p.date}`, "", `> ${p.description}`, "");
    lines.push(p.body.map(blockToMarkdown).join("\n\n"));
  }
  return lines.join("\n") + "\n";
}
