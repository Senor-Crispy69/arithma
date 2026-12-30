const linkClass = 'font-medium text-accent underline underline-offset-2';
const cardClass = 'space-y-3 rounded-xl border border-border bg-surface p-5';
const listClass = 'list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted';
const bodyClass = 'text-sm leading-relaxed text-muted';
const subheadClass = 'pt-2 text-base font-semibold text-text';

export function PrivacyScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="stage-px w-full pb-16 pt-8">
      <article className="mx-auto max-w-3xl space-y-6 break-words">
        <header className="space-y-2 border-b border-border pb-5">
          <button
            type="button"
            onClick={onBack}
            className="text-sm font-medium text-accent hover:underline"
          >
            ← Back to Studio
          </button>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-text sm:text-4xl">
              Privacy Policy
            </h1>
            <p className="text-xs text-muted">Effective Date: 30/12/2026, 23:08:36</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>Arithma — Tactile Mental-Math Studio (arithma.officialdobo.xyz)</span>
            <span className="inline-flex items-center gap-1">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="M4 11L4.5 7.5H2L6.5 1H7.5L7 5H10L5 11H4Z" fill="currentColor" />
              </svg>
              Powered by{' '}
              <a
                href="https://www.cookiebot.com/us/privacy-policy-generator/"
                target="_blank"
                rel="noreferrer"
                className={linkClass}
              >
                Cookiebot
              </a>
            </span>
          </div>
        </header>

        <section className={cardClass}>
          <h2 className="text-lg font-semibold text-text">Introduction and organizational info</h2>
          <p className={bodyClass}>
            We, at Arithma, are dedicated to serving our customers and contacts to the best of our
            abilities. Part of our commitment involves the responsible management of personal
            information collected through our website arithma.officialdobo.xyz, and any related
            interactions. Our primary goals in processing this information include:
          </p>
          <ul className={listClass}>
            <li>Enhancing the user experience on our platform by remembering your training preferences and settings.</li>
            <li>Providing timely support and responding to inquiries or deletion requests.</li>
            <li>Improving Arithma’s mental-math training protocols and syncing reliability.</li>
            <li>Managing optional cloud accounts, leaderboards, and friendships.</li>
          </ul>
          <p className={bodyClass}>
            It is our policy to process personal information with the utmost respect for privacy and
            security. We adhere to all relevant regulations and guidelines to ensure that the data
            we handle is protected against unauthorized access, disclosure, alteration, and
            destruction.
          </p>
          <ul className={listClass}>
            <li>
              We do not have a designated Data Protection Officer (DPO) but remain fully committed
              to addressing your privacy concerns. Contact us at{' '}
              <a href="mailto:malcolm.baldwin622@gmail.com" className={linkClass}>
                malcolm.baldwin622@gmail.com
              </a>{' '}
              or +1 6106393868.
            </li>
          </ul>
          <p className={bodyClass}>
            Your privacy is our priority. Arithma is free to use, contains no advertising, and does
            not run third-party marketing trackers. We collaborate only with essential
            infrastructure providers required to host the app and provide optional account sync.
          </p>
        </section>

        <section className={cardClass}>
          <h2 className="text-lg font-semibold text-text">Scope and application</h2>
          <p className={bodyClass}>
            Our privacy policy protects the personal information of all website visitors, registered
            users, and customers using arithma.officialdobo.xyz.
          </p>
          <p className={bodyClass}>
            Arithma is an offline-first mental-math studio. Every training protocol, trick
            walkthrough, local chart, and invite-code comparison works without an account. While
            signed out, all runs, personal bests, mastery records, themes, studio settings, and
            local friend snapshots remain strictly in your browser’s{' '}
            <code className="font-mono text-text">localStorage</code>.
          </p>
        </section>

        <section className={cardClass}>
          <h2 className="text-lg font-semibold text-text">Data collection and processing</h2>
          <p className={bodyClass}>
            We gather personal data when you use features such as sprints, statistics, and the
            leaderboard, or when you directly provide information to us:
          </p>
          <ul className={listClass}>
            <li>
              <strong className="text-text">Authentication account:</strong> your unique user ID,
              email address, display name, username, and profile picture (avatar URL) provided by
              Google or GitHub during OAuth sign-in, stored in Supabase Auth strictly to
              authenticate your account. None of these fields are shown on public leaderboards.
            </li>
            <li>
              <strong className="text-text">Public leaderboard profile:</strong> your optional{' '}
              <code className="font-mono text-text">@handle</code> and total XP. Completed scored
              runs appear on leaderboards only after you claim a handle.
            </li>
            <li>
              <strong className="text-text">Completed run summaries:</strong> protocol, duration,
              preset label, solved count, average solve time, and timestamp.
            </li>
            <li>
              <strong className="text-text">Friendships:</strong> requests, accepted connections,
              and blocks visible only to the two participating accounts.
            </li>
            <li>
              <strong className="text-text">Private synced studio data:</strong> preferences,
              mastery records, personal bests, activity calendar, and optional keystroke replay
              recordings (<code className="font-mono text-text">run_replays</code>).
            </li>
          </ul>
          <p className={bodyClass}>Key purposes for processing this information:</p>
          <ul className={listClass}>
            <li><strong className="text-text">Authentication and security</strong></li>
            <li><strong className="text-text">Customizing and adapting user experience</strong></li>
          </ul>
        </section>

        <section className={cardClass}>
          <h2 className="text-lg font-semibold text-text">Data storage and protection</h2>
          <h3 className={subheadClass}>Data storage</h3>
          <ul className={listClass}>
            <li>
              Personal information is stored on secure servers located in the United States. Any
              international transfers comply with applicable laws and maintain equivalent data
              protection standards.
            </li>
            <li>
              Hosting partners: Vercel (static hosting), Supabase (authentication and PostgreSQL
              storage), and Google or GitHub OAuth when you choose to sign in.
            </li>
          </ul>
          <h3 className={subheadClass}>Keystrokes stay private</h3>
          <p className={bodyClass}>
            Keystroke replay recordings (<code className="font-mono text-text">run_replays</code>)
            and synced studio state (<code className="font-mono text-text">user_sync_state</code>)
            are protected by PostgreSQL Row-Level Security so only your authenticated account can
            access them. Signed-out visitors and other users cannot read your keystrokes,
            preferences, or email address.
          </p>
        </section>

        <section className={cardClass}>
          <h2 className="text-lg font-semibold text-text">Data processing agreements</h2>
          <p className={bodyClass}>
            When we share data with third-party service providers, we do so under Data Processing
            Agreements (DPAs) that ensure your information is managed in accordance with GDPR and
            other relevant data protection laws.
          </p>
          <h3 className={subheadClass}>Transparency and control</h3>
          <p className={bodyClass}>
            You will be informed of any significant changes to our sharing practices. For queries
            or concerns, contact{' '}
            <a href="mailto:malcolm.baldwin622@gmail.com" className={linkClass}>
              malcolm.baldwin622@gmail.com
            </a>{' '}
            or +1 6106393868.
          </p>
        </section>

        <section className={cardClass}>
          <h2 className="text-lg font-semibold text-text">User rights and choices</h2>
          <p className={bodyClass}>
            In accordance with GDPR and applicable data protection laws, you have the following
            rights:
          </p>
          <ul className={listClass}>
            <li><strong className="text-text">Right of access</strong> (<a href="https://gdpr.eu/article-15-right-of-access/" target="_blank" rel="noreferrer" className={linkClass}>Art. 15 GDPR</a>)</li>
            <li><strong className="text-text">Right to rectification</strong> (<a href="https://gdpr.eu/article-16-right-to-rectification/" target="_blank" rel="noreferrer" className={linkClass}>Art. 16 GDPR</a>)</li>
            <li><strong className="text-text">Right to erasure (‘right to be forgotten’)</strong> (<a href="https://gdpr.eu/article-17-right-to-be-forgotten/" target="_blank" rel="noreferrer" className={linkClass}>Art. 17 GDPR</a>)</li>
            <li><strong className="text-text">Right to restriction of processing</strong> (<a href="https://gdpr.eu/article-18-right-to-restriction-of-processing/" target="_blank" rel="noreferrer" className={linkClass}>Art. 18 GDPR</a>)</li>
            <li><strong className="text-text">Right to data portability</strong> (<a href="https://gdpr.eu/article-20-right-to-data-portability/" target="_blank" rel="noreferrer" className={linkClass}>Art. 20 GDPR</a>)</li>
            <li><strong className="text-text">Right to object</strong> (<a href="https://gdpr.eu/article-21-right-to-object/" target="_blank" rel="noreferrer" className={linkClass}>Art. 21 GDPR</a>)</li>
            <li><strong className="text-text">Right to withdraw consent</strong> (<a href="https://gdpr.eu/article-7-how-to-get-consent-to-collect-personal-data/" target="_blank" rel="noreferrer" className={linkClass}>Art. 7(3) GDPR</a>)</li>
            <li><strong className="text-text">Right to lodge a complaint</strong> (<a href="https://gdpr.eu/article-77-data-subjects-right-to-lodge-a-complaint/" target="_blank" rel="noreferrer" className={linkClass}>Art. 77 GDPR</a>)</li>
          </ul>
          <h3 className={subheadClass}>Export, reset &amp; account deletion</h3>
          <ul className={listClass}>
            <li>Export JSON or CSV backups anytime from <strong className="text-text">Stats → Archive</strong>.</li>
            <li>Clear device history or sign out anytime in <strong className="text-text">Settings → Data &amp; sync</strong>.</li>
            <li>
              Delete your cloud account and cascaded records by emailing{' '}
              <a href="mailto:malcolm.baldwin622@gmail.com" className={linkClass}>
                malcolm.baldwin622@gmail.com
              </a>{' '}
              or opening a request on the public{' '}
              <a
                href="https://github.com/Senor-Crispy69/arithma/issues"
                target="_blank"
                rel="noreferrer"
                className={linkClass}
              >
                Arithma GitHub repository issue tracker
              </a>
              .
            </li>
          </ul>
          <h3 className={subheadClass}>Exercising your rights</h3>
          <p className={bodyClass}>
            Contact{' '}
            <a href="mailto:malcolm.baldwin622@gmail.com" className={linkClass}>
              malcolm.baldwin622@gmail.com
            </a>{' '}
            or +1 6106393868. We may need to verify your identity to protect your information.
          </p>
        </section>

        <section className={cardClass}>
          <h2 className="text-lg font-semibold text-text">Cookies and local storage</h2>
          <p className={bodyClass}>
            Arithma does not use advertising, targeting, or third-party analytics cookies, and does
            not display a cookie consent banner because only strictly necessary browser storage is
            used:
          </p>
          <ul className={listClass}>
            <li>
              <strong className="text-text">Essential local storage (offline-first):</strong> stores
              your training runs, personal bests, mastery records, themes, studio settings, and
              local friend snapshots directly in your browser.
            </li>
            <li>
              <strong className="text-text">Essential session storage (signed in only):</strong>{' '}
              stores your Supabase Auth session token (PKCE flow), cached{' '}
              <code className="font-mono text-text">@handle</code>, and offline sync queue so you
              stay signed in and your runs upload when you reconnect.
            </li>
          </ul>
          <h3 className={subheadClass}>International data transfers</h3>
          <p className={bodyClass}>
            Personal information may be transferred outside your country of residence in compliance
            with applicable regulations including the GDPR.
          </p>
        </section>

        <section className={cardClass}>
          <h2 className="text-lg font-semibold text-text">
            Compliance with United States privacy laws
          </h2>
          <p className={bodyClass}>
            To appeal a decision regarding your request, contact us within 60 days of our response
            at{' '}
            <a href="mailto:malcolm.baldwin622@gmail.com" className={linkClass}>
              malcolm.baldwin622@gmail.com
            </a>{' '}
            or +1 6106393868, including your original request, response date, and explanation.
          </p>
          <p className={bodyClass}>
            For residents of the United States of America, the California Consumer Privacy Act
            provides additional rights:
          </p>
          <h3 className={subheadClass}>A. Individual rights</h3>
          <p className={bodyClass}>
            The California Consumer Privacy Act provides California residents specific rights
            regarding their personal information.
          </p>
          <h3 className={subheadClass}>B. Right to Know</h3>
          <ul className={listClass}>
            <li>The categories of personal information collected</li>
            <li>Specific pieces of personal information collected</li>
            <li>The categories of sources from which we collected personal information</li>
            <li>The purposes for which personal information is used</li>
            <li>The categories of third parties with whom personal information is shared</li>
            <li>The categories of information that are sold or disclosed to third parties</li>
          </ul>
          <h3 className={subheadClass}>C. Right to Delete</h3>
          <p className={bodyClass}>You may request that we delete personal information we have collected about you.</p>
          <h3 className={subheadClass}>D. Right to Correct</h3>
          <p className={bodyClass}>You may ask us to correct inaccurate information that we have about you.</p>
          <h3 className={subheadClass}>E. Right to Limit</h3>
          <p className={bodyClass}>You can request us to limit the use of your sensitive personal information to providing the services you requested.</p>
          <h3 className={subheadClass}>F. Right to Opt-Out</h3>
          <p className={bodyClass}>
            Arithma does not sell or share personal information for cross-context behavioral
            advertising.
          </p>
          <h3 className={subheadClass}>G. Right to Non-Discrimination</h3>
          <p className={bodyClass}>You have the right to be protected from discrimination for exercising your rights.</p>
          <h3 className={subheadClass}>H. Submitting requests</h3>
          <p className={bodyClass}>
            Email{' '}
            <a href="mailto:malcolm.baldwin622@gmail.com" className={linkClass}>
              malcolm.baldwin622@gmail.com
            </a>{' '}
            or call +1 6106393868. We will verify your identity against our records before
            responding.
          </p>
          <h3 className={subheadClass}>J. Sensitive data and/or biometric data</h3>
          <p className={bodyClass}>
            Arithma does not collect sensitive personal data (such as Social Security numbers or
            genetic data) or biometric data. If you ever have questions, email{' '}
            <a href="mailto:malcolm.baldwin622@gmail.com" className={linkClass}>
              malcolm.baldwin622@gmail.com
            </a>
            .
          </p>
          <p className="pt-2 text-xs text-muted">
            Standalone HTML copy:{' '}
            <a href="/privacy/index.html" className={linkClass}>
              /privacy/index.html
            </a>
          </p>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M4 11L4.5 7.5H2L6.5 1H7.5L7 5H10L5 11H4Z" fill="currentColor" />
            </svg>
            Powered by{' '}
            <a
              href="https://www.cookiebot.com/us/privacy-policy-generator/"
              target="_blank"
              rel="noreferrer"
              className={linkClass}
            >
              Cookiebot
            </a>
          </span>
          <a
            href="https://www.cookiebot.com/us/free-privacy-policy-generator/"
            target="_blank"
            rel="noreferrer"
            className={linkClass}
          >
            Generate Yours →
          </a>
        </footer>
      </article>
    </div>
  );
}
