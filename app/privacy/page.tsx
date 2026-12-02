import type { Metadata } from "next";
import { Header, Footer } from "@/components/Chrome";
import { formatDate } from "@/lib/posts";
import { PAGE_UPDATED } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How Offload handles your Google Drive, Gmail and Google Photos data: it runs in your browser, keeps no database, and only photo copies pass through its server, unstored.",
  alternates: { canonical: "/privacy" },
  openGraph: { url: "/privacy", title: "Privacy | Offload" },
};

export default function Privacy() {
  return (
    <div className="site">
      <div className="wrap">
        <Header />
        <main className="prose">
          <h1>Privacy</h1>
          <p className="fine">Last updated {formatDate(PAGE_UPDATED.privacy)}</p>

          <h2>What Offload is</h2>
          <p>
            Offload is a web app at /app on this website. It runs in your browser: when you sign in, Google gives your browser tab
            short-lived access to the accounts you sign in with (up to five), with the permissions you approve on Google&rsquo;s
            screens, and the page talks to Google directly. Offload also works as a connector in AI apps such as Claude and
            ChatGPT: see Offload in AI apps below.
          </p>

          <h2>What it accesses</h2>
          <p>
            <b>Google Drive</b>, so it can list your folders and files, show their sizes and your storage use, and transfer the
            ones you choose from one of your accounts to another. It also reads each account&rsquo;s email address, to show which
            account is which.
          </p>
          <p>
            <b>Gmail</b>, only if you open Gmail cleanup, and only for the accounts you choose. It uses Google&rsquo;s gmail.modify
            permission, which lets it search your mail and move emails to Trash but not delete anything for good. To show
            what a search found, it reads only the subject, sender and date of the newest 20 matches. It never reads, keeps or
            sends what your emails say.
          </p>
          <p>
            <b>Google Photos</b>, only if you copy photos: in the account you copy from, Google&rsquo;s picker shows Offload just
            the photos and videos you select there; in the account you copy to, it can add photos, and can&rsquo;t see or change
            anything already in that account.
          </p>
          <p>
            <b>Sorting picked Google Photos by person</b> works from your own tags: you say who&rsquo;s in each photo, and
            Offload doesn&rsquo;t look at faces. To show the photos you picked as small previews, your browser loads them from
            Google; if it can&rsquo;t, they pass through this website on the way, with that account&rsquo;s short-lived access,
            without being stored or looked at. The names you type are used only for the album and folder names.
          </p>
          <p>
            <b>Faces, on your device only</b>, if you use Sort by people on photos in your Google Drive. The web app reads a
            preview of each photo you selected, finds the faces in it and works out a set of numbers describing each face, so
            faces that look alike can be grouped. All of this runs in your browser, with models served by this website: the
            photos, the face numbers and the small face pictures never leave your device, aren&rsquo;t sent to Offload or anyone
            else, and aren&rsquo;t saved; closing the window forgets them. Offload doesn&rsquo;t know who anyone is: the groups
            are &ldquo;Person 1&rdquo;, &ldquo;Person 2&rdquo; until you name them, and only the folder names you choose are
            written to Drive. It works on Google Drive photos only: Google&rsquo;s rules don&rsquo;t allow grouping faces from the
            Google Photos library. Photos often show people other than you, so use it for photos you have the right to organise.
          </p>

          <h2>What it stores</h2>
          <p>
            Offload has no database. Your files and their names aren&rsquo;t kept anywhere, and the developer can&rsquo;t see your
            files, your photos, your mail or your accounts. The one exception is in your own Drive: if you ask the AI connector to
            watch for new events in Google Photos, it keeps a small private note in each account&rsquo;s Drive application data
            folder (hidden from Drive&rsquo;s file list, uses no storage, and only Offload can read it) holding that account&rsquo;s
            Google Photos and Gmail storage size, the dates it was checked, and the size and dates of the last new event. No
            photos, names or file lists. Asking the assistant to stop watching deletes the note.
          </p>
          <p>
            Auto-balancing settings are kept the same way: if you open Settings and allow it, Offload keeps one small private note
            in your main account&rsquo;s application data folder with the settings you chose (your limit, which files may move,
            ask or move automatically) and the date, number and size of the last balance. That&rsquo;s how the web app, your AI app
            and the Telegram bot share them. It holds no file names or lists. Turning auto-balancing off stops
            it from moving anything.
          </p>
          <p>
            Early access: Offload is open to its first 100 people for now. To count them, it keeps a list in a Google Sheet that
            only the developer can open: the email address of the first account each person signs in with, when, and whether it
            was the web app or an AI app. If the spots are taken, that email (and the name you give, if you use the waitlist form)
            goes on a waitlist in the same sheet instead, and Offload doesn&rsquo;t keep your sign-in. Nothing else about you or
            your accounts is in it. To be removed from either list, email the developer.
          </p>
          <p>
            In your browser, Offload keeps its Google sign-ins in this browser&rsquo;s storage, so reloading, opening a new tab or
            coming back later doesn&rsquo;t sign you out. They&rsquo;re only ever sent to Google. Each one lets Offload act for
            about an hour; after that it asks you to click Continue, and Google renews it. Choosing Sign out removes an account
            from this browser. It also remembers, in your browser, which Google Photos album it made for you, so later copies go
            into the same one.
          </p>
          <p>
            On your files, it labels each item it moves with the account it came from and the date: a private note on the file that
            only Offload can see, so it can tell you later what moved where.
          </p>

          <h2>What passes through this website&rsquo;s server</h2>
          <p>
            For Drive and Gmail, nothing: those happen between your browser and Google. Copying Google Photos is the one exception.
            Browsers can&rsquo;t download photos from Google Photos piece by piece, so each piece passes through this
            website&rsquo;s server on its way from one of your accounts to the other, together with the two short-lived access
            tokens needed for that piece. Nothing is stored, logged or looked at, and the server only ever talks to Google
            Photos&rsquo; own addresses.
          </p>

          <h2>What it changes</h2>
          <p>
            Only what you ask for. When you move files, the sending account asks for the receiving account to become the owner and
            the receiving account accepts straight away; loose items are filed into a folder named after the sender, and the
            sender keeps edit access. Nothing is deleted, and you can move things back.
          </p>
          <p>
            In Gmail cleanup, it moves the emails you confirm to Trash, leaving starred and important ones alone unless you
            say otherwise. It never deletes email for good: Gmail does that after 30 days, or you do it by emptying the Trash.
          </p>
          <p>
            When you copy Google Photos, it adds copies of the photos and videos you pick to your other account, in an album called
            &ldquo;Copied from&rdquo; plus your email. It never changes or deletes your originals; you delete them yourself once
            you&rsquo;ve checked the copies.
          </p>

          <h2>Offload in AI apps</h2>
          <p>
            Offload also works as a connector in AI apps that support MCP, such as Claude and ChatGPT, so you can ask the
            assistant to move Drive files for you. When you add it, this
            website asks you to sign in with the Google accounts you want to link (two to five) and for access to their Google
            Drive. The assistant can then
            show each account&rsquo;s storage use, list the files and folders it owns, and move the ones you agree to from one
            account to the other: the sending account requests the transfer and the receiving account accepts it straight away,
            filing loose items into a folder named after the sender. It labels each item it moves with the account it came from
            and the date, a private note on the file that only Offload can see, so the assistant can later tell you what moved where.
            It doesn&rsquo;t delete anything, and it sends nothing on its own: the only emails are Google&rsquo;s own sharing
            notices, when you ask it to share a folder.
          </p>
          <p>
            It can also ask for two optional, read-only Google Contacts permissions: your saved contacts, and &ldquo;Other
            contacts&rdquo; (people you&rsquo;ve emailed but never saved). They&rsquo;re used for one thing: when you ask the
            assistant to share a Drive folder with someone by name, Offload searches your contacts for that name and gets back only
            names and email addresses, so you can pick the right person. It searches only when you ask, never creates or changes
            contacts, and keeps nothing; the matches go to the AI app so you can choose. It then shares the folder only with the
            people you confirm, and gives them the same access to the files that folder&rsquo;s shortcuts point to, so the shortcuts
            open. Without these permissions you can type an email address instead.
          </p>
          <p>
            It can also ask for two optional Google Photos permissions, the same ones as the web app: Google&rsquo;s picker, which
            shows Offload only the photos and videos you select there, and adding photos to Google Photos, which can&rsquo;t see or
            change anything already in the library. With them, the assistant can count your photos by month and year, show small
            previews in the chat, and copy the photos you picked to another linked account. For photos and videos stored in Google
            Drive, it uses its Drive access to read their dates, sizes and camera details, and shows small previews on request.
          </p>
          <p>
            The connector has no database either. The sign-ins for your linked accounts are encrypted and handed to the AI app as part of
            its connection. This website opens them only while it carries out a request, and keeps nothing afterwards. File names,
            sizes, dates and links pass through it on their way to the AI app, which shows them to you in the chat, and so do the
            small photo previews you ask for; that app&rsquo;s own privacy policy (Anthropic&rsquo;s for Claude, OpenAI&rsquo;s for
            ChatGPT) covers what it does with your conversation. When you copy Google Photos from the AI app, each photo passes
            through this website in pieces on its way to your other account, as in the web app, without being stored or looked at.
            Other file contents are never read. Watching for new events runs only when the AI app asks (for example from a daily
            scheduled task you set up there): it reads each account&rsquo;s storage size, compares it with the note above, and never
            picks, copies or shares photos unless you say yes in the chat.
          </p>

          <h2>Removing access</h2>
          <p>
            You can remove Offload&rsquo;s access at any time from your Google Account, under Security, then Third-party apps with
            account access. Do the same in each account you signed in with, in the web app or in an AI app. Removing the Offload connector in the AI app&rsquo;s settings also ends that app&rsquo;s
            access.
          </p>

          <h2>Use of Google user data</h2>
          <p>
            Offload&rsquo;s use of information received from Google APIs follows the Google API Services User Data Policy,
            including the Limited Use requirements.
          </p>
        </main>
        <Footer />
      </div>
    </div>
  );
}
