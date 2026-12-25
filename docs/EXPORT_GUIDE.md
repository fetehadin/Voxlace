# Export your posts for Voxlace

Voxlace learns how you write from posts you've already published. This guide shows how to get those posts out of Telegram, X and LinkedIn, and what to do if a file is refused. You can start with one platform and add the others later.

| Platform | Upload this | How long the export takes |
|---|---|---|
| Telegram | `result.json` | Minutes, on your own computer |
| X | The archive ZIP | Usually within a day |
| LinkedIn | The export ZIP, or `Shares.csv` from it | Up to a day |

Files can be at most **64 MB**. Menu names on each platform change now and then; look for the closest match.

Upload each file at [voxlace.com/import](https://voxlace.com/import), or from **Profile → Import posts**.

## Before you start

- **Your file isn't kept.** Voxlace reads it once, saves only your posts, and never stores the file.
- **Voxlace never asks for your Telegram, X or LinkedIn password.** You download the export yourself.
- **Keep exports private.** X and LinkedIn archives can hold messages and contacts. Voxlace doesn't open those parts, but don't send the ZIP to anyone, attach it to a bug report or commit it to the repo.

## Telegram

You need **Telegram Desktop** on a computer, and a channel you write in.

1. Open your channel in Telegram Desktop.
2. Open the **⋮** menu and choose **Export chat history**.
3. Untick photos, videos and other files. Voxlace only needs the text.
4. Set the format to **JSON**, not HTML.
5. Export, then open the folder it made and find `result.json`.
6. In Voxlace, choose **Telegram** and upload `result.json`.

Export **one channel**, not your whole account. A full-account export is refused.

## X

1. On X, open **Settings → Your account → Download an archive of your data** and request it.
2. Wait for X to tell you it's ready, then download the ZIP.
3. In Voxlace, choose **X** and upload the ZIP as it is. Don't unpack it.

From the ZIP, Voxlace reads only your posts and your account id, which it uses to tell your own threads from replies to other people.

### If the X archive is larger than 64 MB

The archive includes your photos and videos, so it can be too big. Make a smaller ZIP:

1. Unpack the archive.
2. Make a new, empty folder named `data`.
3. From the archive's own `data` folder, copy in these files, if you have them:
   - `tweets.js`, and any `tweets-part1.js`, `tweets-part2.js` and so on
   - `note-tweet.js` (the full text of long posts)
   - `account.js` (your account id)
4. Compress the new `data` **folder itself**, not the files inside it.
5. Upload that ZIP.

You can also upload `tweets.js` on its own, but the result is worse: the later posts in your threads are skipped as replies, and long posts are cut short.

## LinkedIn

1. On LinkedIn, open **Settings → Data privacy → Get a copy of your data**.
2. Choose the **larger archive**, or tick **Posts**. The small, quick one has no posts.
3. Wait for LinkedIn's email, then download the ZIP.
4. In Voxlace, choose **LinkedIn** and upload the ZIP. If it's too big, unpack it and upload only `Shares.csv`.

LinkedIn doesn't include likes or comments, so Voxlace treats all your LinkedIn posts equally.

## After you upload

Voxlace shows how many posts it found, then learns from about 100 a minute. You can leave the page; it keeps going.

Some posts are skipped on purpose:

- forwards, reposts and replies to other people
- photos or files without text, and posts that are only a link
- posts shorter than 15 characters
- posts with a hashtag on your excluded list, such as `#family` or `#memes` (change the list in **Profile → About you**)

Uploading a newer export later is safe. Posts already imported aren't added twice.

## If something goes wrong

| What you see | What to do |
|---|---|
| The file is larger than 64 MB | Telegram: export without photos and videos. X: [make a smaller ZIP](#if-the-x-archive-is-larger-than-64-mb). LinkedIn: upload only `Shares.csv` |
| This is a full-account export | Export a single channel from its own **⋮** menu |
| This isn't a valid Telegram export | Export again with the format set to JSON, and let it finish |
| This ZIP has no data/tweets.js | Upload the ZIP from X unchanged. If you made a smaller one, compress the `data` folder itself |
| This LinkedIn export has no Shares.csv | Request the larger archive, or tick **Posts** |
| This ZIP file is damaged | Download the export again |
| Only some posts can be learned today | You've reached the daily limit. Try again after midnight UTC |

Still stuck? Send the exact message and the platform through **Profile → Feedback**. Don't attach your export.
