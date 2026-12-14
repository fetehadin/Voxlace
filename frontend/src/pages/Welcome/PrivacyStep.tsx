import { Link } from 'react-router'
import { ErrorNote } from '../../components/ErrorNote'
import { useAcceptPrivacy } from '../../api/me'

/**
 * FR-37: a short privacy notice before any upload. Plain words, no legalese. It leads with what
 * you get (7 Dec 2026), then the promises.
 */
export function PrivacyStep() {
  const accept = useAcceptPrivacy()
  return (
    <div data-world="paper" className="min-h-dvh bg-paper text-ink">
      <main className="mx-auto max-w-[640px] px-4 py-16">
        <h1 className="font-display text-display leading-tight font-medium tracking-[-0.01em] text-balance">
          Voxlace writes posts that sound like you
        </h1>
        <p className="mt-2 text-pretty text-muted">
          It learns from the posts you already wrote, and you approve every post. Here is how it
          handles them, in short:
        </p>
        <ul className="mt-6 list-disc space-y-3 pl-5">
          <li>
            <b>We keep the text of your own posts</b> and the drafts you make, so Voxlace can write
            in your voice. Nobody else can see them.
          </li>
          <li>
            <b>Your export file is read once and deleted.</b> We skip reposts, forwards and other
            people's messages.
          </li>
          <li>
            <b>Google's Gemini AI processes your posts</b> to learn your voice and write drafts.
            When Gemini is busy, <b>Groq</b> writes the draft instead. We never train an AI model on
            your posts.
          </li>
          <li>
            <b>We never ask for your social media passwords</b> and never post anything without your
            approval.
          </li>
          <li>
            <b>You can export or delete everything at any time</b> in Profile → Settings.
          </li>
        </ul>
        <p className="mt-6 text-sm text-muted">
          The full{' '}
          <Link to="/privacy" target="_blank" className="text-thread underline underline-offset-4">
            privacy policy
          </Link>{' '}
          and{' '}
          <Link to="/terms" target="_blank" className="text-thread underline underline-offset-4">
            terms of use
          </Link>{' '}
          have the details.
        </p>
        {accept.isError && <ErrorNote className="mt-6">{accept.error.message}</ErrorNote>}
        <button
          type="button"
          onClick={() => accept.mutate()}
          disabled={accept.isPending}
          className="mt-8 min-h-10 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary disabled:bg-sunken disabled:text-muted"
        >
          I understand, continue
        </button>
      </main>
    </div>
  )
}
