import { untilLifted } from '../../api/admin'

/** A UTC day ("2026-12-06") as "6 Dec", labelled in UTC like the charts. */
export const utcDay = (day: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  )

export const shortDate = (iso: string, zone?: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: zone,
  }).format(new Date(iso))

export function suspendedText(iso: string, zone?: string): string {
  if (untilLifted(iso)) return 'Suspended until lifted'
  const when = new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: zone,
  }).format(new Date(iso))
  return `Suspended until ${when}`
}

export const ROLE_LABEL = { admin: 'Admin', super: 'Super admin' } as const

/** A suspension counts only while its end is still ahead. */
export const isSuspended = (iso: string | null | undefined): iso is string =>
  Boolean(iso && new Date(iso) > new Date())
