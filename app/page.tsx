import { Header, Footer } from "@/components/Chrome";
import { HeroDemo } from "@/components/HeroDemo";
import { GmailDemo } from "@/components/GmailDemo";
import { DupesDemo } from "@/components/DupesDemo";
import { BalanceDemo } from "@/components/BalanceDemo";
import { SortShareDemo } from "@/components/SortShareDemo";
import { CopyUrl } from "@/components/CopyUrl";
import { ClaudeMark, OpenAIMark, TelegramMark, WorksWith } from "@/components/BrandMarks";
import { TelegramDemo } from "@/components/TelegramDemo";
import { HeroBackdrop, HeroFloaters, StepArt, PrivacyArt, BandArt } from "@/components/Illustrations";
import { Ribbon } from "@/components/Ribbon";
import { ScrollFx } from "@/components/ScrollFx";
import { APP_URL, FAQS, SITE_DESCRIPTION, SITE_NAME, SITE_URL, TELEGRAM_BOT, TELEGRAM_URL } from "@/lib/site";

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      inLanguage: "en",
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: SITE_NAME,
      alternateName: ["Offload AI storage manager", "Offload Google Drive storage manager", "Offload bulk transfer tool"],
      url: `${SITE_URL}/`,
      description: SITE_DESCRIPTION,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Web browser",
      browserRequirements: "Requires a Google account",
      image: `${SITE_URL}/og-image.png`,
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      featureList: [
        "Free AI-powered Google storage manager for all your Google accounts",
        "Works with ChatGPT, Claude and other AI assistants: check storage, find files and move them by asking",
        "Free Google Drive storage manager",
        "Bulk transfer of Google Drive files to another Google account",
        "Transfer ownership of whole Google Drive folders, including subfolders",
        "Find and move files larger than 100 MB",
        "Move photos and videos stored in Google Drive",
        "Copy Google Photos to another Google account",
        "Bulk delete Gmail emails by category, size, age, sender or subject",
        "Accept all incoming transfers at once",
        "See folder sizes and storage use",
        "Move Drive files between your accounts by asking Claude, ChatGPT or other AI assistants",
        "Sort Google Photos by person into albums and Google Drive folders, by asking ChatGPT or Claude",
        "Share a Drive folder with friends picked from your Google Contacts",
        "See photos and videos month by month and year by year, with previews in the chat",
      ],
    },
    {
      "@type": "FAQPage",
      "@id": `${SITE_URL}/#faq`,
      mainEntity: FAQS.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
  ],
};

const STEPS = [
  {
    title: "Sign in with your accounts",
    body: "Open Offload and sign in with the account that’s full, then your other one. You can link up to five, and each shows how much space it has left.",
  },
  {
    title: "Pick what to move",
    body: "Choose whole folders, your biggest files, or photos and videos. Every folder shows its size, so you know exactly how much you’ll free.",
  },
  {
    title: "Move it, and the space is yours",
    body: "Offload hands ownership over and the other account accepts it straight away, subfolders included. The files now count against that account, and the first one has room to breathe.",
  },
];

const FEATURES = [
  {
    title: "Whole folders",
    body: "Every subfolder and file comes along, with the structure kept exactly as it was.",
    icon: "M3 6.5A2.5 2.5 0 0 1 5.5 4h3.6c.6 0 1.2.24 1.65.66L12.2 6H18.5A2.5 2.5 0 0 1 21 8.5v9A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-11Z",
  },
  {
    title: "The space hogs",
    body: "See everything over 100 MB, biggest first, and move the files that take up the most room in one go.",
    icon: "M4 20h16M7 16V9M12 16V4M17 16v-5",
  },
  {
    title: "Photos and videos",
    body: "Browse thumbnails of the images and videos in your Drive, select a whole screen at once, and send.",
    icon: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm4.5 6a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5ZM21 15l-5-5L5 19",
  },
  {
    title: "Duplicates, across accounts",
    body: "Find files stored more than once, in one account or across all of them, by what's inside, not their name. Keep one copy, trash the rest.",
    icon: "M8 8h11v11H8zM5 16V5h11M11.5 13.5l2 2 3.5-4",
  },
  {
    title: "Auto-balancing",
    body: "Set a limit for your main account and opt in. When new files push it over, Offload hands them to your other accounts, the one with the most room first.",
    icon: "M12 4v16M8 20h8M5 8h14M5 8l-2.5 6a2.5 2.5 0 0 0 5 0L5 8ZM19 8l-2.5 6a2.5 2.5 0 0 0 5 0L19 8Z",
  },
  {
    title: "One inbox to accept",
    body: "The receiving account sees everything waiting for it and takes it all with a single click.",
    icon: "M4 13h4l2 3h4l2-3h4M5.5 5h13L21 13v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5l2.5-8Z",
  },
  {
    title: "Gmail cleanup",
    body: "Find old promotions, social updates and emails with big attachments, and move thousands to Trash at once.",
    icon: "M4 7h16M10 11v6M14 11v6M9 7V4h6v3M6 7l1 13h10l1-13",
  },
  {
    title: "Google Photos too",
    body: "Copy the photos you pick into your other account's Google Photos. Offload can't delete the originals: you do that in Google Photos to free the space.",
    icon: "M8 8h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1ZM4 16V5a1 1 0 0 1 1-1h11",
  },
  {
    title: "Sort photos by person",
    body: "Tell your AI who's who, and it files a trip's photos into an album or Drive folder per person. A photo with three people goes in all three, stored once.",
    icon: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20a6 6 0 0 1 12 0M16 4.5a3 3 0 0 1 0 5.6M18 14.5a6 6 0 0 1 3 5.5",
  },
  {
    title: "Share with friends",
    body: "Say “share Riya’s folder with her”. Offload finds her email in your Google Contacts, you confirm, and Google sends her the link.",
    icon: "M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8.6 13.5l6.8 4M15.4 6.5l-6.8 4",
  },
  {
    title: "Your photos, month by month",
    body: "Ask your AI how many photos you took each year, which month was busiest, or to show you last July. Previews appear right in the chat.",
    icon: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6ZM4 10h16M8 2v4M16 2v4",
  },
];

const SORT_POINTS = [
  {
    title: "You say who’s who",
    body: "In chat, your AI suggests the groups from previews. In the web app, you tap who’s in each photo. Either way you name and check every group, and no face data is kept.",
    icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 21a7 7 0 0 1 14 0",
  },
  {
    title: "Stored once",
    body: "A photo with three friends in it is in all three folders, but only takes up the space of one.",
    icon: "M8 8h11v11H8zM5 16V5h11",
  },
  {
    title: "Only who you confirm",
    body: "Contacts are read-only and searched only when you ask. Nothing is shared until you say yes, view-only by default.",
    icon: "M5 12.5l4.5 4.5L19 7.5",
  },
  {
    title: "Deleting is yours",
    body: "Offload can’t delete from Google Photos. Check the copies, then delete the originals there yourself.",
    icon: "M4 7h16M10 11v6M14 11v6M9 7V4h6v3M6 7l1 13h10l1-13",
  },
];

export default function Home() {
  return (
    <div className="site">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <ScrollFx />
      <div className="wrap">
        <Header />

        <main>
          <section className="hero" aria-labelledby="hero-title">
            <HeroBackdrop />
            <div className="hero-copy">
              <a className="news" href="#auto-balance">
                <span className="news-tag">New</span>
                Auto-balancing: your main account never fills up
                <span aria-hidden="true">&rarr;</span>
              </a>
              <p className="kicker">Free AI-powered Google storage manager</p>
              <h1 id="hero-title">Move Google Drive files to your <mark>other account</mark></h1>
              <p className="lede">
                Google storage full? Offload is a free, <span className="nowrap">AI-powered</span> storage manager for all your Google accounts. It bulk moves
                your folders, large files and photos to another account you own, finds files you&rsquo;ve stored twice, keeps your main account under a limit you set, and clears out Gmail in bulk, in the app or by
                asking ChatGPT or Claude. The space frees up as soon as the other account accepts. From the chat, it can also sort
                your photos by person and share each folder with the right friend.
              </p>
              <div className="cta">
                <a className="btn btn-main btn-lg" href={APP_URL}>
                  Open Offload
                </a>
                <a className="btn btn-quiet btn-lg" href="#how">
                  See how it works
                </a>
              </div>
              <ul className="assure" aria-label="At a glance">
                <li>Free tool</li>
                <li>Bulk transfer</li>
                <li>Works with ChatGPT and Claude</li>
                <li>Nothing to install</li>
                <li>Files never leave Google</li>
              </ul>
            </div>
            <div className="hero-art">
              <HeroFloaters />
              <HeroDemo />
            </div>
          </section>

          <Ribbon />

          <section id="how" className="block" aria-labelledby="how-title">
            <p className="kicker" data-reveal>Three steps, no installs</p>
            <h2 id="how-title" data-reveal>How it works</h2>
            <ol className="steps">
              {STEPS.map((s, i) => (
                <li key={s.title} data-reveal style={{ "--d": i } as React.CSSProperties}>
                  <StepArt step={i} />
                  <div className="step-body">
                    <span className="n" aria-hidden="true">
                      {i + 1}
                    </span>
                    <div>
                      <h3>{s.title}</h3>
                      <p>{s.body}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="block" aria-labelledby="what-title">
            <h2 id="what-title" data-reveal>One <span className="nowrap">AI-powered</span> tool to manage your Google storage</h2>
            <div className="features">
              {FEATURES.map((f, i) => (
                <div className="feat" key={f.title} data-reveal style={{ "--d": i % 3 } as React.CSSProperties}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={f.icon} />
                  </svg>
                  <h3>{f.title}</h3>
                  <p>{f.body}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="stats" aria-label="Offload in numbers">
            <div className="stat" data-reveal>
              <b>
                <span data-count="5">5</span>
              </b>
              <span>Google accounts in one place</span>
            </div>
            <div className="stat" data-reveal style={{ "--d": 1 } as React.CSSProperties}>
              <b>
                <span data-count="75">75</span>
                <small>GB</small>
              </b>
              <span>of free Google storage across five accounts</span>
            </div>
            <div className="stat" data-reveal style={{ "--d": 2 } as React.CSSProperties}>
              <b>
                <span data-count="0">0</span>
              </b>
              <span>of your files stored by Offload</span>
            </div>
            <div className="stat" data-reveal style={{ "--d": 3 } as React.CSSProperties}>
              <b>
                <span data-count="30">30</span>
                <small>days</small>
              </b>
              <span>to restore any email you trash</span>
            </div>
          </section>

          <section id="gmail" className="block gmail-block" aria-labelledby="gmail-title">
            <div>
              <h2 id="gmail-title">Clean up Gmail in bulk</h2>
              <p className="lede">
                Old promotions, newsletters and emails with big attachments fill the same storage as your Drive. Pick a filter,
                see how many emails match, and move them all to Trash at once instead of a page at a time.
              </p>
              <ul className="trust">
                <li>
                  <h3>Quick filters</h3>
                  <p>Promotions, Social, Updates, bigger than 10 MB, older than a year, or your own words, subject and sender.</p>
                </li>
                <li>
                  <h3>See before you trash</h3>
                  <p>The count and the newest matches update as you type, with a link to the same search in Gmail.</p>
                </li>
                <li>
                  <h3>Safe by default</h3>
                  <p>Starred and important emails are left alone, and everything goes to Trash, where you can restore it for 30 days.</p>
                </li>
              </ul>
            </div>
            <div data-reveal className="demo-lift">
              <GmailDemo />
            </div>
          </section>

          <section id="duplicates" className="block gmail-block dupes-block" aria-labelledby="dupes-title">
            <div data-reveal className="demo-lift">
              <DupesDemo />
            </div>
            <div>
              <p className="kicker">New: one check across all your accounts</p>
              <h2 id="dupes-title">Find files you&rsquo;ve stored twice</h2>
              <p className="lede">
                The same trip video in both your accounts, a backup folder uploaded twice, a pile of &ldquo;Copy of&rdquo; files.
                Each copy eats free storage. Google only ever looks at one account at a time; Offload checks all of them together
                and finds every copy by what&rsquo;s inside it, whatever it&rsquo;s called.
              </p>
              <ul className="trust">
                <li>
                  <h3>Across all your accounts</h3>
                  <p>Up to five Google accounts compared at once, biggest files first, so the copies that free the most show up in seconds.</p>
                </li>
                <li>
                  <h3>Keeps the right copy</h3>
                  <p>Shared copies first, then the account with the most room, then the original. Pick another with one tap.</p>
                </li>
                <li>
                  <h3>Can&rsquo;t lose the last one</h3>
                  <p>Extras go to Drive&rsquo;s Trash for 30 days, and only after Offload checks the copy you keep is still there, unchanged.</p>
                </li>
              </ul>
              <p className="clink-row">
                <a className="clink" href="/blog/find-duplicate-files-google-drive">How it works</a>
                <a className="clink" href="/blog/find-duplicate-files-chatgpt-claude">Ask ChatGPT or Claude instead</a>
              </p>
            </div>
          </section>

          <section id="auto-balance" className="block gmail-block balance-block" aria-labelledby="balance-title">
            <div>
              <p className="kicker">New: set it once, opt in</p>
              <h2 id="balance-title">Your main account never fills up</h2>
              <p className="lede">
                New files always land in the same account, so that&rsquo;s the one that fills. Tell Offload what to keep it under, and when
                new files push it over, it hands them to your other accounts, the one with the most room first. You still open
                and edit them in the same folders; only the account they count against changes.
              </p>
              <ul className="trust">
                <li>
                  <h3>Your rules</h3>
                  <p>Pick the limit, how full the other accounts may get, and what may move: new files only, or photos and videos only.</p>
                </li>
                <li>
                  <h3>Asks first, if you like</h3>
                  <p>Offload shows what it would move and waits for your yes, or moves on its own and tells you what it did.</p>
                </li>
                <li>
                  <h3>Checked every day</h3>
                  <p>Whenever you open Offload, plus a daily check from the Telegram bot or your AI app. Nothing is copied or deleted.</p>
                </li>
              </ul>
              <p className="clink-row">
                <a className="clink" href="/blog/auto-balance-google-storage-across-accounts">How it works</a>
                <a className="clink" href="/blog/auto-balance-google-storage-chatgpt-claude">Set it up from ChatGPT or Claude</a>
              </p>
            </div>
            <div data-reveal className="demo-lift">
              <BalanceDemo />
            </div>
          </section>

          <section id="claude" className="block claude-block" aria-labelledby="claude-title">
            <div>
              <p className="kicker">New: Offload in your AI chat</p>
              <div className="ai-head">
                <span className="ai-logos" aria-hidden="true">
                  <OpenAIMark size={38} />
                  <ClaudeMark size={38} />
                </span>
                <h2 id="claude-title">
                  Just <mark>ask your AI</mark>
                </h2>
              </div>
              <p className="lede">
                Add Offload to Claude, ChatGPT or any AI app that supports MCP connectors, and manage all your Google accounts from
                the chat, up to five. Ask how much space each one has, where a file is, or to move a folder across. It finds it,
                checks with you, and moves it. Nobody has to open the other account to accept.
              </p>
              <WorksWith />
              <ol className="csteps">
                <li>
                  Copy Offload&rsquo;s connector address:
                  <CopyUrl url={`${SITE_URL}/mcp`} />
                </li>
                <li>
                  Add it as a custom connector:
                  <ul className="capps">
                    <li>
                      <ClaudeMark size={15} /> <b>Claude:</b> Settings &rarr; Connectors &rarr; Add custom connector
                    </li>
                    <li>
                      <OpenAIMark size={15} /> <b>ChatGPT:</b> turn on Developer mode in Settings, then create a connector
                    </li>
                  </ul>
                  <a className="clink" href="#add-connector">Step-by-step for Claude and ChatGPT &darr;</a>
                </li>
                <li>
                  Select <b>Connect</b> and sign in with each account: first the one that&rsquo;s full, then the ones that
                  receive files. Two is enough; you can link up to five.
                </li>
                <li>Ask away. It shows you what it&rsquo;ll move and how much it frees before anything changes.</li>
              </ol>
            </div>
            <div className="chat" aria-label="Example conversation with an AI assistant">
              <p className="msg you" data-reveal style={{ "--d": 0 } as React.CSSProperties}>What&rsquo;s eating my storage? I&rsquo;m out of space on my main account.</p>
              <div className="msg claude" data-reveal style={{ "--d": 1 } as React.CSSProperties}>
                <span className="tool">Offload &middot; get_accounts, find_files</span>
                <p>
                  <b>you@gmail.com</b> is at 14.6 of 15 GB. The biggest things are in <b>Videos/2023</b> (6.2 GB, 41 files) and
                  three phone backups (2.8 GB). Of your other accounts, <b>you.archive@gmail.com</b> has the most room, 11 GB
                  free. Want me to move Videos/2023 there?
                </p>
              </div>
              <p className="msg you" data-reveal style={{ "--d": 2 } as React.CSSProperties}>Yes, move the folder.</p>
              <div className="msg claude" data-reveal style={{ "--d": 3 } as React.CSSProperties}>
                <span className="tool">Offload &middot; transfer_files</span>
                <p>
                  Done: 41 files moved, <b>6.2 GB freed</b>. They&rsquo;re in &ldquo;Transferred from you@gmail.com&rdquo; in
                  your archive account, with the folder kept as it was.
                </p>
              </div>
              <p className="msg you" data-reveal style={{ "--d": 4 } as React.CSSProperties}>Where&rsquo;s my wedding video now?</p>
              <div className="msg claude" data-reveal style={{ "--d": 5 } as React.CSSProperties}>
                <span className="tool">Offload &middot; find_files</span>
                <p>
                  In <b>you.archive@gmail.com</b>, inside Videos/2023. It moved there today from your main account.
                </p>
              </div>
            </div>

            <section id="add-connector" className="connect-guide" aria-labelledby="add-connector-title">
              <h3 id="add-connector-title">How to add a connector in Claude and ChatGPT</h3>
              <p className="cg-intro">
                A connector lets your AI app use another service on your behalf. Offload&rsquo;s connector address is{" "}
                <code>{`${SITE_URL}/mcp`}</code>. You only add it once: after that it&rsquo;s there in every chat, on the web,
                desktop and phone apps.
              </p>
              <div className="cg-cards">
                <article className="cg-card">
                  <h4>
                    <ClaudeMark size={22} /> Add Offload to Claude
                  </h4>
                  <ol className="cg-steps">
                    <li>
                      Open <b>claude.ai</b> or the Claude desktop app and go to <b>Settings</b> &rarr; <b>Connectors</b> (in some
                      versions it&rsquo;s under <b>Customize</b> &rarr; <b>Connectors</b>).
                    </li>
                    <li>
                      Select <b>Add custom connector</b>.
                    </li>
                    <li>
                      Name it <b>Offload</b> and paste <code>{`${SITE_URL}/mcp`}</code> as the remote MCP server URL. Leave the
                      advanced OAuth fields empty, then select <b>Add</b>.
                    </li>
                    <li>
                      Select <b>Connect</b> next to Offload. A Google sign-in opens: sign in with the account that&rsquo;s full
                      first, then each account that should receive files, and allow access.
                    </li>
                    <li>
                      In a new chat, open the <b>+</b> (or tools) menu and make sure <b>Offload</b> is switched on. Then ask,
                      for example, &ldquo;How much space do my Google accounts have?&rdquo;
                    </li>
                  </ol>
                  <p className="cg-note">
                    <b>Plans:</b> Free accounts can add one custom connector; Pro and Max can add as many as they like. On Team
                    and Enterprise, an owner adds Offload once in the organization&rsquo;s Connectors settings, and each member
                    then selects Connect.
                  </p>
                </article>
                <article className="cg-card">
                  <h4>
                    <OpenAIMark size={22} /> Add Offload to ChatGPT
                  </h4>
                  <ol className="cg-steps">
                    <li>
                      Open <b>chatgpt.com</b> and go to <b>Settings</b> &rarr; <b>Apps &amp; Connectors</b> (sometimes just{" "}
                      <b>Connectors</b> or <b>Apps</b>).
                    </li>
                    <li>
                      Open <b>Advanced settings</b> and switch on <b>Developer mode</b>. On work accounts, an admin may have to
                      allow it first.
                    </li>
                    <li>
                      Back on the connectors page, select <b>Create</b>. Name it <b>Offload</b>, paste{" "}
                      <code>{`${SITE_URL}/mcp`}</code> as the MCP server URL, choose <b>OAuth</b> for authentication, tick{" "}
                      <b>I trust this application</b> and select <b>Create</b>.
                    </li>
                    <li>
                      Sign in with Google when asked: the full account first, then each account that should receive files.
                    </li>
                    <li>
                      In a new chat, select <b>+</b> &rarr; <b>More</b> &rarr; <b>Developer mode</b> and turn on <b>Offload</b>.
                      Then ask, for example, &ldquo;Move my Videos folder to my other account.&rdquo;
                    </li>
                  </ol>
                  <p className="cg-note">
                    <b>Plans:</b> custom connectors through Developer mode are on paid plans (Plus, Pro, Business, Enterprise
                    and Edu), not the free plan. OpenAI moves these menus from time to time; if you can&rsquo;t find Developer
                    mode, search Settings for &ldquo;Developer&rdquo;.
                  </p>
                </article>
              </div>
              <p className="cg-foot">
                Other AI apps that support remote MCP connectors work the same way: add <code>{`${SITE_URL}/mcp`}</code> as a
                custom connector and sign in with Google. Nothing to install, and you can remove the connector at any time from
                the same settings page.
              </p>
            </section>
          </section>

          <section id="sort-share" className="block sort-block" aria-labelledby="sort-share-title">
            <div>
              <p className="kicker">New in ChatGPT and Claude</p>
              <h2 id="sort-share-title">
                Sort photos by person, then <mark>share them</mark>
              </h2>
              <p className="lede">
                Back from a trip or a wedding with hundreds of photos? Pick them in Google Photos, tell your AI who&rsquo;s who,
                and Offload files them into a folder for each person. Then it finds your friends in your Google Contacts and
                sends each one their own folder.
              </p>
              <ul className="sd-points">
                {SORT_POINTS.map((p, i) => (
                  <li key={p.title} data-reveal style={{ "--d": i } as React.CSSProperties}>
                    <h3>
                      <span aria-hidden="true">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                          <path d={p.icon} />
                        </svg>
                      </span>
                      {p.title}
                    </h3>
                    <p>{p.body}</p>
                  </li>
                ))}
              </ul>
              <a className="clink" href="/blog/send-friends-their-trip-photos-google-drive">
                How it works, step by step &rarr;
              </a>
            </div>
            <SortShareDemo />
          </section>

          <section id="telegram" className="block tg-block" aria-labelledby="telegram-title">
            <div>
              <p className="kicker">New: Offload in Telegram</p>
              <div className="ai-head" data-reveal>
                <span className="tg-logo" aria-hidden="true">
                  <TelegramMark size={44} />
                </span>
                <h2 id="telegram-title">
                  Free up space from <mark>Telegram</mark>
                </h2>
              </div>
              <p className="lede">
                Message the Offload bot, link your Google accounts once, and check your storage or move big files with a quick
                command. It&rsquo;s handy on your phone, and you don&rsquo;t need to open the app.
              </p>
              <ul className="trust">
                <li className="tg-point" data-reveal style={{ "--d": 0 } as React.CSSProperties}>
                  <h3>See your storage</h3>
                  <p>
                    <code>/storage</code> shows how full each account is, and <code>/big</code> lists the files taking the most space.
                  </p>
                </li>
                <li className="tg-point" data-reveal style={{ "--d": 1 } as React.CSSProperties}>
                  <h3>Find and move</h3>
                  <p>
                    <code>/find holiday</code> searches every account. <code>/move 1 3</code> moves those files to your other account
                    after you tap Confirm.
                  </p>
                </li>
                <li className="tg-point" data-reveal style={{ "--d": 2 } as React.CSSProperties}>
                  <h3>Nothing deleted</h3>
                  <p>
                    Files change owner, so the space is freed. <code>/autobalance on 80</code> checks every day and moves new files
                    when your main account passes 80%. Send <code>/unlink</code> any time to disconnect.
                  </p>
                </li>
              </ul>
              <div className="cta tg-cta" data-reveal style={{ "--d": 3 } as React.CSSProperties}>
                <a className="btn btn-lg tg-open" href={TELEGRAM_URL} target="_blank" rel="noopener">
                  <TelegramMark size={22} className="tg-open-mark" />
                  Open @{TELEGRAM_BOT}
                </a>
              </div>
            </div>
            <div data-reveal className="demo-lift tg-demo">
              <TelegramDemo />
            </div>
          </section>

          <section className="block privacy-block" aria-labelledby="privacy-title">
            <div>
              <h2 id="privacy-title">Your files never leave Google</h2>
              <p className="lede">
                Offload stores none of your files. For Drive it asks Google to change who owns your files, the
                same thing you could do one file at a time in Drive&rsquo;s share settings, just thousands at once. Gmail cleanup
                happens inside Google too. Only Google Photos copies pass through Offload&rsquo;s server, in pieces, without
                being stored. Contacts are read-only, and only used to find the email of someone you ask to share with.
              </p>
              <PrivacyArt />
            </div>
            <ul className="trust">
              <li>
                <h3>Runs in your browser</h3>
                <p>Offload talks to Google straight from your browser, signed in as you. Your sign-in never reaches our server.</p>
              </li>
              <li>
                <h3>No database</h3>
                <p>Nothing about your files is kept anywhere. The developer can&rsquo;t see your files or your account.</p>
              </li>
              <li>
                <h3>Revoke access any time</h3>
                <p>Remove Offload from your Google Account&rsquo;s third-party access settings whenever you like.</p>
              </li>
            </ul>
          </section>

          <section id="faq" className="block faq-block" aria-labelledby="faq-title">
            <div className="faq-side">
              <h2 id="faq-title">Questions</h2>
              <p>Everything people ask before moving their files. Still unsure? Try it on one small folder first.</p>
              <a className="btn btn-main" href={APP_URL}>
                Open Offload
              </a>
            </div>
            <div className="faq">
              {FAQS.map(({ q, a }) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </section>

          <section className="band" aria-labelledby="band-title" data-reveal>
            <BandArt />
            <div>
              <h2 id="band-title">Free up your Google storage today</h2>
              <p>A free, <span className="nowrap">AI-powered</span> storage manager for your Google accounts. A few clicks or one question, and the &ldquo;storage full&rdquo; warning is gone.</p>
            </div>
            <a className="btn btn-light btn-lg" href={APP_URL}>
              Open Offload
            </a>
          </section>
        </main>

        <Footer />
      </div>
    </div>
  );
}
