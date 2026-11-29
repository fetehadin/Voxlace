// PROTOTYPE (throwaway): copy shared by the three landing variants. Every answer must match
// what the app does today (FR-50); fold the winner's copy into the real page.

export const TRY = '/' // the guest box (moves to /try in the real build)
export const SIGNUP = '/login'

export const CHECKIN = 'Fixed the login bug that kicked people out after a minute.'

export const DRAFTS = {
  x: 'Spent the morning chasing a bug that logged people out after 60 seconds.\n\nThe token was refreshing. The page just never asked for the new one.\n\nFixed. Stay logged in, friends.',
  linkedin:
    'A small fix with a big effect today: people were being logged out after a minute.\n\nThe session was refreshing correctly, but the page kept using the old token. One change, and everyone stays signed in.\n\nThe quiet bugs are often the ones users feel most.',
  telegram:
    'Quick update 👋\n\nThe "logged out after a minute" bug is gone. The app now picks up the fresh login in the background, so you stay signed in.\n\nThanks for the reports!',
} as const

export const GENERIC =
  '🚀 Excited to share that I successfully resolved a critical authentication issue today! Debugging is a journey of continuous learning. 💡 #coding #developer #growth'
export const YOURS =
  'Spent the morning chasing a bug that logged people out after 60 seconds. The token was refreshing; the page just never asked for the new one. Fixed.'

export const STEPS = [
  {
    title: 'Teach it your voice',
    body: 'Upload the posts you already wrote. X, LinkedIn and Telegram all let you download them.',
  },
  {
    title: 'Say what you did',
    body: 'One line about your day. No blank page, no prompt to write.',
  },
  {
    title: 'Approve and post',
    body: 'Ask for changes in plain words. Pick a time. Nothing goes out until you approve it.',
  },
] as const

export const TRUST = [
  ['You approve every post', 'Nothing is posted without your click.'],
  ['No passwords', 'You upload exports; we never log in as you.'],
  ['Never trains AI on you', 'Your posts are examples, not training data.'],
  ['Delete anytime', 'Export or erase everything from Settings.'],
] as const

export const FAQ = [
  [
    'What is Voxlace?',
    'A writing helper for people who post about their work. You say what you did today, and Voxlace drafts a post for X, LinkedIn and Telegram that sounds like you.',
  ],
  [
    'Who is it for?',
    'Developers, designers, teachers, founders, freelancers: anyone who wants to share their work regularly without staring at a blank page.',
  ],
  [
    'Does Voxlace ever post without me?',
    'No. X and LinkedIn open with your text ready and you press post yourself. The Telegram bot posts only drafts you approved, at the time you chose.',
  ],
  [
    'How does it sound like me?',
    'It reads the posts you already wrote and uses the closest ones as examples each time it writes. The more you import, the more it sounds like you.',
  ],
  [
    'Do I need old posts to start?',
    'No. Without them, drafts use a clean general style. Import your posts any time to make them sound like you.',
  ],
  [
    'Do you need my social media passwords?',
    'Never. You upload the export file each platform gives you, and for Telegram you add our bot to your channel yourself.',
  ],
  [
    'Is my writing used to train AI?',
    'No. No model is trained on your posts. They are only shown to the AI as examples when it writes your draft.',
  ],
  [
    'Will it make things up?',
    'Drafts may only use what you give them: your check-in, your profile and what you choose to share. If something reads wrong, ask for a change or edit it.',
  ],
  [
    'Can I schedule posts?',
    'Yes. Approve a draft with a day and time and it goes on your calendar. Voxlace reminds you when it is due, and the Telegram bot can post it for you.',
  ],
  [
    'Is it free?',
    'Yes, with a daily number of free drafts. Need more? Add your own AI key, for example a free one from Google Gemini or Groq.',
  ],
  [
    'What do you keep, and can I delete it?',
    'Your imported posts, profile, check-ins and drafts, so the app works. Export or delete all of it from Settings at any time.',
  ],
  [
    'Can I try it without an account?',
    'Yes. Write what you did and get drafts right away. Nothing is saved on our server until you create an account.',
  ],
] as const
