### Service Information

- Service Name: Grades.com (review management for businesses)
- Service Website: https://www.grades.com
- API Documentation: https://app.grades.com/openapi.json (Reviews API, key from https://my.grades.com/connect). Also a remote MCP server: https://mcp.grades.com/mcp
- Mastra tools package (already published, MIT): https://www.npmjs.com/package/@gradescom/mastra, source https://github.com/smart-sites/mastra-grades

### Use Case

Mastra agents that help a business keep up with customer reviews. `@gradescom/mastra` exposes five tools made with `createTool()` and Zod input schemas:

- `list_businesses`, `search_reviews` (Google and other review sites, by words, stars, dates or reply status) and `review_summary` (totals for a period): read-only
- `draft_reply`: returns a suggested reply, nothing is posted
- `send_review_request`: emails one customer a review request; the description tells the model to send only after the user confirms, and `requireApprovalToSend: true` sets Mastra's `requireApproval` so the run suspends until a person approves

```ts
import { Agent } from '@mastra/core/agent'
import { createGradesTools } from '@gradescom/mastra'

export const reviewsAgent = new Agent({
  id: 'reviews-agent',
  name: 'Reviews Agent',
  instructions: 'You help a business owner keep up with customer reviews.',
  model: 'openai/gpt-5-mini',
  tools: createGradesTools({ requireApprovalToSend: true }),
})
```

Request: list it on the Integrations > Tools page. A ready page in the format of the existing tool pages (Tavily, Parallel) is at https://github.com/smart-sites/mastra-grades/blob/main/docs/grades.mdx, for `docs/src/content/en/integrations/tools/grades.mdx`. Happy to adjust it or to have it point at the MCP server through `MCPClient` instead, whichever you prefer.

### Verification

- [x] I have searched the existing issues to make sure this integration hasn't already been requested
- [x] I have checked that this service has a public API that can be integrated
