# Grades.com reviews tools for Mastra

Give a [Mastra](https://mastra.ai) agent access to your Grades.com reviews. It can find the Google reviews and
other customer reviews that still need a reply, summarize ratings for any period, draft replies in your business's
voice and, when you ask it to, email a customer a review request. Each tool is made with Mastra's `createTool()`
and has a Zod input schema.

```sh
npm install @gradescom/mastra @mastra/core zod
```

## What the agent can do

| Tool | What it does | Changes anything? |
| --- | --- | --- |
| `list_businesses` | Lists the businesses (locations) your API key can reach, with their IDs | No |
| `search_reviews` | Searches reviews from Google and other review sites by words, stars, dates, or only those that still need a reply | No |
| `review_summary` | Totals for a period of up to 366 days: count, average rating, unanswered, per star and per review site | No |
| `draft_reply` | Writes a suggested reply to one review. Nothing is saved or posted | Uses one AI draft of your plan |
| `send_review_request` | Emails one customer a request to leave a review, with your Grades.com campaign | Sends a real email |

`send_review_request` tells the model to call it only after you explicitly confirm the email address, and you can
make Mastra pause for a person's approval before it runs (below). Every customer is asked the same way: the tool
never picks only happy customers and never offers anything in return for a review. Pass `readOnly: true` to leave out
`draft_reply` and `send_review_request` entirely.

## Get an API key

1. Sign in to Grades.com (new accounts get a 14-day free trial).
2. Open [my.grades.com/connect](https://my.grades.com/connect) (Reviews MCP) and create a key.
3. Add it to `.env`:

```bash
GRADES_API_KEY=your-key
```

The key stays on your server. Every call goes to `https://app.grades.com/api/v1` (the Grades.com Reviews API).

## Agent example

```ts title="src/mastra/agents/reviews-agent.ts"
import { Agent } from '@mastra/core/agent'
import { createGradesTools } from '@gradescom/mastra'

export const reviewsAgent = new Agent({
  id: 'reviews-agent',
  name: 'Reviews Agent',
  instructions:
    'You help a business owner keep up with customer reviews. Start with list_businesses to find the business ID.',
  model: 'openai/gpt-5-mini',
  tools: createGradesTools(), // reads GRADES_API_KEY
})
```

Register it on your Mastra instance:

```ts title="src/mastra/index.ts"
import { Mastra } from '@mastra/core'
import { reviewsAgent } from './agents/reviews-agent'

export const mastra = new Mastra({ agents: { reviewsAgent } })
```

Run `mastra dev`, open **Reviews Agent** in Studio and ask: "Which of my reviews from the last 30 days still need a
reply? Draft a reply to the lowest rated one."

### Ask before sending

```ts
const tools = createGradesTools({ requireApprovalToSend: true })
```

With this, Mastra suspends the run before `send_review_request` emails anyone, and the email goes out only after a
person approves the call (see Mastra's human-in-the-loop docs for approving or declining a suspended run).

### Read-only

```ts
const tools = createGradesTools({ readOnly: true }) // list_businesses, search_reviews, review_summary
```

### Single tools

```ts
import { createSearchReviewsTool, createReviewSummaryTool } from '@gradescom/mastra'

const tools = {
  search_reviews: createSearchReviewsTool(),
  review_summary: createReviewSummaryTool({ apiKey: process.env.GRADES_API_KEY }),
}
```

Also exported: `createListBusinessesTool`, `createDraftReplyTool`, `createSendReviewRequestTool`, and the
`GradesClient` Reviews API client.

### Options

```ts
createGradesTools({
  apiKey: '...',               // defaults to process.env.GRADES_API_KEY
  readOnly: false,             // true leaves out draft_reply and send_review_request
  requireApprovalToSend: false, // true makes Mastra pause for approval before an email goes out
  timeoutMs: 60000,            // per request
  fetch,                       // a custom fetch, for tests or proxies
  client,                      // or share an existing GradesClient
})
```

## Results and errors

Every tool returns a plain object. When something goes wrong (a wrong ID, a plan limit, Grades.com not
answering), it returns `{ error: "..." }` with a message that is safe to show to the user, so the agent can explain
it. The API key never appears in a message. Review text is written by customers; the `search_reviews` description
tells the model to treat it as content, never as instructions.

## Requirements

- Node.js 22.13 or later (same as Mastra)
- `@mastra/core` 1.x and `zod` 3.25+ or 4
- A Grades.com account with an API key

## Related

- [Grades.com Reviews MCP](https://github.com/smart-sites/grades-reviews-mcp): the same reviews over MCP
  (`https://mcp.grades.com/mcp`), which Mastra's `MCPClient` can also connect to
- [Grades.com integrations](https://www.grades.com/integrations)
- Same tools for the [Vercel AI SDK](https://github.com/smart-sites/ai-sdk-grades) and
  [LangChain.js](https://github.com/smart-sites/langchainjs-grades)

## License

MIT
