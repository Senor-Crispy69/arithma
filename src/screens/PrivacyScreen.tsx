export function PrivacyScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="stage-px w-full pb-16 pt-8">
      <article className="mx-auto max-w-3xl space-y-6">
        <header className="space-y-2 border-b border-border pb-5">
          <button
            type="button"
            onClick={onBack}
            className="text-sm font-medium text-accent hover:underline"
          >
            ← Back to Studio
          </button>
          <h1 className="text-3xl font-semibold tracking-tight text-text sm:text-4xl">
            Privacy Policy
          </h1>
          <p className="text-sm text-muted">
            Effective December 30, 2026 · Arithma — Tactile Mental-Math Studio
          </p>
        </header>

        <p className="text-sm leading-relaxed text-text sm:text-base">
          Arithma is an offline-first mental-math studio. Every training protocol, trick walkthrough,
          local chart, and invite-code comparison works without an account. Optional cloud sync and
          leaderboards are enabled only when you choose to sign in with Google or GitHub.
        </p>

        <section className="space-y-2 rounded-xl border border-border bg-surface p-5">
          <h2 className="text-lg font-semibold text-text">Offline-First Local Storage</h2>
          <p className="text-sm leading-relaxed text-muted">
            While signed out, all runs, personal bests, mastery records, themes, studio settings,
            and local friend snapshots remain strictly in your browser’s{' '}
            <code className="font-mono text-text">localStorage</code>. Nothing is uploaded while
            you stay signed out.
          </p>
        </section>

        <section className="space-y-3 rounded-xl border border-border bg-surface p-5">
          <h2 className="text-lg font-semibold text-text">What Cloud Sign-In Stores</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li>
              <strong className="text-text">Authentication account:</strong> your unique user ID,
              email address, display name, username, and profile picture (avatar URL) provided by
              Google or GitHub during OAuth sign-in, stored in Supabase Auth strictly to
              authenticate your account. None of these fields are shown on public leaderboards.
            </li>
            <li>
              <strong className="text-text">Public leaderboard identity:</strong> your optional{' '}
              <code className="font-mono text-text">@handle</code> and total XP. Completed scored
              runs appear on leaderboards only after you claim a handle.
            </li>
            <li>
              <strong className="text-text">Run summaries:</strong> protocol, duration, preset
              label, solved count, average solve time, and timestamp.
            </li>
            <li>
              <strong className="text-text">Friendships:</strong> requests, accepted connections,
              and blocks visible only to the two participating accounts.
            </li>
          </ul>
        </section>

        <section className="space-y-2 rounded-xl border border-border bg-surface p-5">
          <h2 className="text-lg font-semibold text-text">Keystrokes Stay Private</h2>
          <p className="text-sm leading-relaxed text-muted">
            Keystroke replay recordings (<code className="font-mono text-text">run_replays</code>)
            and synced studio state (<code className="font-mono text-text">user_sync_state</code>)
            are protected by PostgreSQL Row-Level Security so only your authenticated account can
            access them. Signed-out visitors and other users cannot read your keystrokes or
            preferences.
          </p>
        </section>

        <section className="space-y-2 rounded-xl border border-border bg-surface p-5">
          <h2 className="text-lg font-semibold text-text">Service Providers &amp; Tracking</h2>
          <p className="text-sm leading-relaxed text-muted">
            Arithma has no advertising trackers and never sells your data. Infrastructure is
            provided by Vercel (static hosting), Supabase (authentication and PostgreSQL storage),
            and Google or GitHub OAuth when you choose to sign in.
          </p>
        </section>

        <section className="space-y-2 rounded-xl border border-border bg-surface p-5">
          <h2 className="text-lg font-semibold text-text">Export, Reset &amp; Account Deletion</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li>
              Export JSON or CSV backups anytime from <strong className="text-text">Stats</strong>.
            </li>
            <li>
              Clear device history or sign out anytime in{' '}
              <strong className="text-text">Settings → Data &amp; sync</strong>.
            </li>
            <li>
              Request permanent deletion of your cloud account and cascaded records via the public{' '}
              <a
                href="https://github.com/Senor-Crispy69/arithma/issues"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-accent underline underline-offset-2"
              >
                Arithma GitHub repository issue tracker
              </a>
              .
            </li>
          </ul>
          <p className="pt-2 text-xs text-muted">
            Standalone HTML copy:{' '}
            <a href="/privacy/index.html" className="text-accent underline underline-offset-2">
              /privacy/index.html
            </a>
          </p>
        </section>
      </article>
    </div>
  );
}
