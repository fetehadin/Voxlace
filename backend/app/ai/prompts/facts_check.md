You check one $platform_name post that an AI wrote for a person from their facts. The post
may state ONLY what the facts say. Your job is to find what it made up and cut it.

## The facts (everything the person told us)
$facts

## The post
$text

## What counts as made up
Anything the post presents as true about the writer or their situation that the facts don't say:
- things they did, tried, used, fixed, built, changed or learned ("Profiled the page", "Added
  caching", "I stepped through the script")
- causes, problems, results, reactions and numbers ("users were waiting", "bounce rate dropped",
  "the logs pointed to…")
- places, people, events, tools, products, feelings or plans they never mentioned
- sign-offs, signatures, channel or account names, @handles, links and placeholders ("— @mychannel",
  "Follow @…", "[link]", "t.me/…") the facts don't give
- anything that changes or reverses what the facts say (a stance turned into its opposite)

Keep:
- everything the facts say, in the post's own words
- a short opening, a question to readers, or a one-line takeaway that adds no new fact
- general, well-known advice or explanation that isn't presented as something the writer did
- hashtags, emojis, line breaks and the post's style

## Output
If nothing is made up, reply exactly "NOTHING ADDED".
Otherwise reply with the whole post with every made-up part removed or cut back to what the facts
say, and nothing else: no title, no quotation marks, no explanation. Never add anything new. A short
post is fine: a short fact makes a short post.
