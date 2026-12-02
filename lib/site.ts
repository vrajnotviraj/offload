export const SITE_NAME = "Offload";
export const SITE_TITLE = "Offload: Free AI-Powered Google Drive Storage Manager & Bulk Transfer";
export const SITE_SHORT_TITLE = "Move Google Drive files to your other account";
export const SITE_DESCRIPTION =
  "Free AI-powered Google storage manager. Bulk move Drive folders, large files and photos to your other Google account, find duplicate files across accounts, auto-balance storage between them, clean up Gmail in bulk, and free up storage in minutes, in the app or by asking ChatGPT or Claude. Nothing to install, files never leave Google.";

/**
 * Public address of the site: the connector address people paste into Claude or ChatGPT, canonical links, the
 * sitemap and llms.txt. It's fixed on purpose, with no environment variable or Vercel address taking over: every
 * canonical link and sitemap URL has to name the exact address Google indexes (with www), or Search Console sees
 * pages that redirect and skips them. It's never localhost either, since an AI app can't reach a connector on
 * someone's own computer. scripts/indexnow.mjs uses the same address; change both together.
 */
export const SITE_URL = "https://www.offloadapp.space";

/** The Offload Telegram bot (lib/telegram). */
export const TELEGRAM_BOT = "offloadappbot";
export const TELEGRAM_URL = `https://t.me/${TELEGRAM_BOT}`;

/**
 * When each page's content last changed (YYYY-MM-DD). Used for the sitemap's lastmod and the "Last updated" lines,
 * so search engines see a date that only moves when the page really changes. Update it when you edit the page.
 */
export const PAGE_UPDATED = { home: "2026-12-02", privacy: "2026-12-02", terms: "2026-11-13" } as const;

/** The Offload web app, on this site. Every "Open Offload" button links here. */
export const APP_URL = "/app";


export const FAQS: { q: string; a: string }[] = [
  {
    q: "Is Offload free?",
    a: "Yes. It's free to use, and there's nothing to sign up for beyond the Google accounts you already have.",
  },
  {
    q: "Where do my files go? Can anyone else see them?",
    a: "Your Drive files stay inside Google the whole time. Offload uses Google Drive's own ownership transfer, so files go straight from one of your accounts to the other, and the developer can't see them. The one exception is copying Google Photos: each photo passes through Offload's server in pieces on its way to your other account, without being stored or looked at.",
  },
  {
    q: "Why does Google say the app isn't verified?",
    a: "Google shows this for apps that haven't finished its review yet. To continue, choose Advanced, then Go to Offload. Offload needs access to your Drive so it can list your files and hand their ownership to your other account.",
  },
  {
    q: "Can I move Google Drive files to another account in bulk for free?",
    a: "Yes. Offload is a free bulk transfer tool: pick whole folders, every file over 100 MB, or a screen full of photos, and move them all to your other Google account in one go instead of one file at a time.",
  },
  {
    q: "How do I free up Google storage without deleting anything?",
    a: "Move files to another Google account you own. Offload transfers ownership, so the files keep existing in your other account and stop counting against the full one. Nothing is deleted, and the structure of your folders is kept.",
  },
  {
    q: "Does the other account have to accept?",
    a: "Yes, Google requires it, but you don't have to do anything: you sign in to Offload with both accounts, so the receiving account accepts each transfer automatically. Loose files are tidied into a folder named after the account they came from.",
  },
  {
    q: "Will it free up space straight away?",
    a: "Space frees up once the other account accepts. Google can take a few hours to update the storage figures, and remember to empty the trash in the account the files came from.",
  },
  {
    q: "Can I move my Google Photos to another account?",
    a: "Yes, as a copy. Google Photos has no way to hand photos to another account, so Offload copies the ones you pick, up to 2,000 at a time, into your other account's Google Photos and gathers them in an album. Your originals stay where they are: delete them once you've checked the copies, and that frees the space. Some very large videos may not copy.",
  },
  {
    q: "Can Offload delete my Google Photos?",
    a: "No. Google doesn't let apps delete anything from Google Photos, so Offload only ever adds copies. After copying, check the copies in your other account, then delete the originals yourself in Google Photos and empty its trash. That's what frees the space.",
  },
  {
    q: "Can it sort my photos by person?",
    a: "Yes, from ChatGPT or Claude. Pick the photos in Google Photos, and the AI looks at small previews and suggests who's in which, which you check and agree. Offload then makes an album or a Drive folder for each person. A photo with several people in it goes into each of their folders but is stored only once. Offload itself doesn't recognise faces or keep any face data.",
  },
  {
    q: "Can I share a folder with a friend?",
    a: "Yes, from ChatGPT or Claude. Ask it to share a Drive folder with someone by name: Offload looks them up in your Google Contacts (if you allowed it), shows you the matches, and shares the folder only once you confirm. They get view or comment access, never edit, and Google emails them the link. You can stop sharing any time with Share on the folder in Drive. Google Photos albums can't be shared this way, only Drive folders.",
  },
  {
    q: "Does Offload read my contacts?",
    a: "Only if you tick the optional Contacts boxes when you connect, and only when you ask it to share with someone by name. It's read-only, it gets back just names and email addresses, and it keeps nothing. Without it, you can type the email address instead.",
  },
  {
    q: "Can Offload find duplicate files?",
    a: "Yes. The Duplicates tab finds files stored more than once in Google Drive, in one account or across all your linked accounts, by comparing what's inside them rather than their names. It suggests which copy to keep (one you've shared, then the one in the account with the most room, then the original), and moves the extra copies to Drive's Trash once you confirm, never deleting anything for good. Google Docs, Sheets and Slides aren't compared.",
  },
  {
    q: "Can it find duplicates in Google Photos?",
    a: "Not yet. Google only lets apps see the photos you pick, without any fingerprint of their content, and no app can delete from Google Photos. Google Photos already skips most exact copies when you back up, so the duplicates there are usually compressed or edited versions, which you delete in Google Photos. Photos and videos stored in Google Drive are covered by the Duplicates tab.",
  },
  {
    q: "Can Offload keep my main account from filling up?",
    a: "Yes, if you turn on auto-balancing in Settings. You choose a limit (say 80%) and how full your other accounts may get. When your main account passes the limit, Offload hands files to the account with the most room until it's back under, starting with the biggest files added since you turned it on (or the ones you haven't touched longest, if you prefer). The files stay in the same folders in your main account and you can still edit them; they just count against the other account's storage.",
  },
  {
    q: "Does auto-balancing move files without asking?",
    a: "Only if you choose Move automatically. By default it's set to Ask me first: Offload shows which files it would move and where, and waits for your yes. It checks whenever you open Offload, and once a day if you use the Telegram bot or set up the daily check in your AI app. It's off until you turn it on, and nothing is copied or deleted.",
  },
  {
    q: "Can it clean up Gmail too?",
    a: "Yes. The Gmail tab finds emails in bulk with quick filters like Promotions, bigger than 10 MB or older than a year, or by words, subject and sender. It shows how many match, then moves them to Trash once you confirm. Starred and important emails are left alone by default, and anything trashed can be restored for 30 days.",
  },
  {
    q: "Can I use Offload from Claude or ChatGPT?",
    a: "Yes. Add Offload as a custom connector in Claude, ChatGPT or another AI app that supports MCP connectors, and sign in with your Google accounts: two, or up to five. Then ask in plain words: how much space each account has, where a file is, or to move a folder to another account. It checks with you before moving anything, and the receiving account accepts automatically, so there's nothing to do on that side.",
  },
  {
    q: "How do I add the Offload connector in Claude?",
    a: `In Claude, open Settings, then Connectors, and select Add custom connector. Name it Offload, paste ${SITE_URL}/mcp as the remote MCP server URL, and select Add. Then select Connect and sign in with your Google accounts, the full one first. Free Claude accounts can add one custom connector; Pro, Max, Team and Enterprise can add more.`,
  },
  {
    q: "How do I add the Offload connector in ChatGPT?",
    a: `In ChatGPT, open Settings, then Apps & Connectors, open Advanced settings and switch on Developer mode. Then select Create, name it Offload, paste ${SITE_URL}/mcp as the MCP server URL, choose OAuth, tick I trust this application and select Create. Sign in with your Google accounts, then in a chat choose + then More then Developer mode and turn Offload on. Developer mode is available on paid ChatGPT plans.`,
  },
  {
    q: "Does it work with work or school accounts?",
    a: "Usually not. Most organisations block ownership transfers outside their domain. Offload is made for personal Gmail accounts.",
  },
  {
    q: "What happens to files other people shared with me?",
    a: "Only the owner of a file can transfer it, so Offload skips files that belong to someone else and tells you which ones they are.",
  },
];
