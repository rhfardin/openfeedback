# OpenFeedback

Collect bug reports and feature ideas privately. Moderators write a separate summary before anything appears on a public roadmap. Visitors can vote on the published items. Runs on Cloudflare Workers with D1 and plain browser JavaScript.

**v0.1.0 · Developer preview · MIT · Node.js 24.11+**

![Local demo with synthetic sample data](docs/preview.png)

## Try it locally

```sh
git clone https://github.com/rhfardin/openfeedback.git
cd openfeedback
npm ci
npm test
node -e "console.log('ADMIN_TOKEN='+crypto.randomUUID())" > .dev.vars
npm run db:local
npm start -- --local
```

Run the token generation command only on a fresh checkout. It overwrites .dev.vars. Visit [the local board](http://localhost:8787), submit a report and choose **Moderate**. Paste the token value from .dev.vars. Write a summary, choose Planned, Building or Shipped and confirm. Return to Roadmap to see what visitors see. The screenshot above shows synthetic data. A new database starts empty.

## Embed the widget

Load the script once with defer on your own site, using the deployed board origin.

```html
<script defer src="https://feedback.example.com/widget.js"></script>
```

The button opens a form in a separate iframe. It never reads the host page or automatically takes a screenshot. The user picks an image, reviews a resized copy and can drag over private areas to cover them or remove the upload. Only the re-encoded JPEG is sent by the widget. Inspect it carefully. There is no automatic detection of private data.

## Visibility rules

| Data                                                       | Who sees it                              |
| ---------------------------------------------------------- | ---------------------------------------- |
| Original title, details and optional screenshot            | Moderator inbox only                     |
| Report ID, category, stage, curated summary and vote count | Board visitors after publication         |
| Browser-generated voting ID                                | Local storage and the server when voting |

Set an item back to Private to remove it from the board and clear the summary. Existing votes remain until deletion. The moderator can open a GitHub issue draft for a saved public summary. Only the summary goes into the draft URL. Review it on GitHub before submitting. Deleting a report also deletes its votes. It cannot remove previously shared copies.

## Cloudflare setup

[Start with Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/rhfardin/openfeedback) or configure Wrangler yourself. The [Cloudflare setup guide](https://developers.cloudflare.com/workers/platform/deploy-buttons/) describes resource provisioning. Choose a D1 database for the DB binding and check that the deploy command is `npm run deploy`. It deploys the Worker and then applies remote migrations. Confirm the database before applying migrations.

For manual setup, authenticate Wrangler, create a D1 database, enter its name and database_id in the D1 binding in wrangler.jsonc, then run `npm run deploy`. Set a long random ADMIN_TOKEN as a Worker secret with `npx wrangler secret put ADMIN_TOKEN` or the Cloudflare dashboard. Keep it out of source control. The inbox rejects access if the secret is missing or shorter than 24 characters. Test the public and moderator views separately.

## Before exposing it to real traffic

This preview is for small, trusted pilots. Configure rate limits for submissions and votes, restrict embedding to trusted origins using a frame-ancestors policy, protect moderator access and decide on retention and deletion rules. There is one shared moderator token. Uploaded data is stored in D1 and is not end-to-end encrypted. The API caps requests at 240,000 bytes and JPEG data URLs at 210,000 characters. It checks the declared format, without scanning the binary contents. The public board shows up to 100 posts. A browser ID discourages repeat votes, but users can reset it. Do not use this as a verified poll.

## Related projects

[Fider](https://github.com/getfider/fider) handles feedback prioritization. [Feedlog](https://github.com/linkcraftstudio/feedlog) includes boards, roadmaps and changelogs. OpenFeedback concentrates on the handoff from a potentially sensitive report to a deliberately written public summary.

## Contributing

Add a test for inbox pagination with tied creation dates and verify the public projection never includes attachments. See [the contribution guide](CONTRIBUTING.md) and [MIT license](LICENSE).

## Triage unpublished feedback

Open the moderator inbox and select **Private** to work through unpublished reports. Change the stage to review planned, active or shipped work. Each change returns to page one. The authenticated endpoint accepts `GET /api/inbox?stage=Private&page=0` and filters before selecting the ten rows on a page. Omit `stage` to see all reports. The public board continues to show only published summaries.
