import { supabase } from '../../lib/auth'
import { suspendedText } from '../Admin/format'

/** FR-57: a super admin suspended this account. Nothing in the app works until it ends. */
export function SuspendedStep({
  email,
  until,
  zone,
}: {
  email: string
  until: string
  zone?: string
}) {
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Your account is suspended</h1>
      <p className="mt-2 text-muted">
        {suspendedText(until, zone)}. Your drafts and posts are kept, and nothing is posted for you
        meanwhile. If you think this is a mistake, write to{' '}
        <a
          href="mailto:voxlacesupport@gmail.com"
          className="text-thread underline underline-offset-4"
        >
          voxlacesupport@gmail.com
        </a>
        .
      </p>
      <p className="mt-6 text-sm text-muted">
        Logged in as {email}.{' '}
        {supabase && (
          <button
            type="button"
            onClick={() => supabase?.auth.signOut()}
            className="underline underline-offset-4"
          >
            Log out
          </button>
        )}
      </p>
    </main>
  )
}
