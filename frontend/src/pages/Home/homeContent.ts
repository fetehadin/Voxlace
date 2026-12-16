/**
 * The homepage's words (FR-50, DESIGN.md §4.6). Every sentence must match what the app does
 * today: change it in the same PR as the behaviour. Amharic is promised only once FR-56's
 * test is done.
 */

export const TRY = '/try'

/** The check-in and drafts the hero's app window replays. Written for the page, not a user's. */
export const REPLAY = {
  checkin: 'Fixed the bug that logged people out after a minute.',
  drafts: {
    x: [
      'Spent the morning on a bug that logged people out after 60 seconds.',
      'The login refreshed fine. The page just kept using the old one.',
      'Fixed. Stay signed in.',
    ],
    linkedin: [
      'A small fix with a big effect today: people were being logged out after a minute.',
      'The session refreshed correctly, but the page held on to the old token. One change, and everyone stays signed in.',
    ],
    telegram: [
      'Quick update 👋',
      'The “logged out after a minute” bug is gone. You now stay signed in.',
      'Thanks for the reports!',
    ],
  },
} as const

/**
 * How it works, in one order everywhere: the homepage's three steps and the three cards of How
 * Voxlace works (critique F4, 7 Dec 2026). Writing comes first, as in the app: importing your
 * posts is what makes the drafts yours, not what you must do before the first one.
 */
export const STEPS = [
  {
    title: 'Say what you did today',
    body: 'Write one line about your day. Voxlace drafts a post for X, LinkedIn and Telegram, each in its own format.',
  },
  {
    title: 'It learns your voice',
    body: 'Upload the posts you already wrote: each app lets you download them. The file is read once and deleted. Until then, drafts use a general style.',
  },
  {
    title: 'You approve every post',
    body: 'Ask for changes in plain words, then approve it now or for a time. Nothing goes out until you do.',
  },
] as const

export const WHERE = {
  x: 'Opens X with your post in the box. You press Post.',
  linkedin: 'Copies your post and opens LinkedIn. You paste and post.',
  telegram: 'Copies your post, or our bot posts it to your channel at the time you approved.',
} as const

/** What Voxlace never does: the promises behind "You approve every post". */
export const NEVER = [
  'Post anything you haven’t approved.',
  'Ask for your social media passwords.',
  'Train an AI model on your posts.',
  'Keep your data after you delete it.',
] as const

export const FAQ = [
  [
    'What is Voxlace?',
    'A writing helper for people who share their work. You say what you did today, and Voxlace drafts a post for X, LinkedIn and Telegram that sounds like you.',
  ],
  [
    'Who is it for?',
    'Developers, designers, teachers, founders, freelancers: anyone who wants to post about their work regularly without starting from a blank page.',
  ],
  [
    'Does Voxlace ever post without me?',
    'No. X and LinkedIn open with your post ready and you press post yourself. The Telegram bot posts only drafts you approved, at the time you chose.',
  ],
  [
    'How does it sound like me?',
    'It reads the posts you already wrote and shows the AI the closest ones as examples each time it writes. The more you import, the more it sounds like you.',
  ],
  [
    'Do I need old posts to start?',
    'No. Without them, drafts use a plain, general style. Import your posts whenever you like to make them sound like you.',
  ],
  [
    'Do you need my social media passwords?',
    'Never. You upload the export file each platform gives you, and for Telegram you add our bot to your channel yourself.',
  ],
  [
    'Is my writing used to train AI?',
    'No. No model is trained on your posts. They are only shown to the AI as examples while it writes your draft.',
  ],
  [
    'Will it make things up?',
    'Drafts may only use what you give them: your check-in, your profile and what you choose to share. If something reads wrong, ask for a change or edit it.',
  ],
  [
    'Can I schedule posts?',
    'Yes. Approve a draft with a day and time and it goes on your calendar. Voxlace reminds you when it’s due, and the Telegram bot can post it for you.',
  ],
  [
    'Is it free?',
    'Yes. You get a number of free drafts each day. Need more? Get a key from an AI service, such as the free ones from Google Gemini or Groq, and paste it in Profile. Drafts written with your own key aren’t counted.',
  ],
  [
    'What do you keep, and can I delete it?',
    'Your imported posts, profile, check-ins and drafts, so the app works. You can export or delete all of it from Profile at any time.',
  ],
  [
    'Can I try it without an account?',
    'Yes. Write what you did and get drafts straight away. Nothing is saved on our server until you create an account, and your drafts come with you when you do.',
  ],
] as const
