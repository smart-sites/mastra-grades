/**
 * Grades.com reviews for Mastra: search reviews, summaries, reply drafts, review requests.
 *
 * @example
 * ```ts
 * import { Agent } from '@mastra/core/agent'
 * import { createGradesTools } from '@gradescom/mastra'
 *
 * export const reviewsAgent = new Agent({
 *   id: 'reviews-agent',
 *   name: 'Reviews Agent',
 *   instructions: 'You help a business owner keep up with customer reviews.',
 *   model: 'openai/gpt-5-mini',
 *   tools: createGradesTools(), // reads GRADES_API_KEY
 * })
 * ```
 */
import { createTool } from '@mastra/core/tools'
import { GradesClient, type GradesClientOptions } from './client.js'
import {
  DESCRIPTIONS,
  draftReplySchema,
  listBusinessesSchema,
  reviewSummarySchema,
  searchReviewsSchema,
  sendReviewRequestSchema,
} from './schemas.js'

export { GradesClient, GradesError, KEY_MESSAGE, BASE_URL } from './client.js'
export type {
  Business,
  DraftReplyArgs,
  ErrorResult,
  GradesClientOptions,
  Review,
  ReviewSummaryArgs,
  SearchReviewsArgs,
  SendReviewRequestArgs,
} from './client.js'
export { DESCRIPTIONS, READ_ONLY_TOOL_NAMES, TOOL_NAMES } from './schemas.js'
export type { GradesToolName } from './schemas.js'

export const VERSION = '0.1.0'
const USER_AGENT = `gradescom-mastra/${VERSION}`

export interface GradesToolsOptions extends GradesClientOptions {
  /** An existing client to share. When set, `apiKey`, `fetch`, `timeoutMs` and `userAgent` are ignored. */
  client?: GradesClient
  /** True to leave out draft_reply and send_review_request (no AI drafts, no emails). */
  readOnly?: boolean
  /**
   * True to make Mastra pause the run for a person's approval before send_review_request emails a customer
   * (Mastra tool approval). Default false: the tool description already tells the model to ask first.
   */
  requireApprovalToSend?: boolean
}

function makeClient(options: GradesToolsOptions): GradesClient {
  return options.client ?? new GradesClient({ userAgent: USER_AGENT, ...options })
}

/** list_businesses: the businesses (locations) the API key can reach. Read-only. */
export function createListBusinessesTool(options: GradesToolsOptions = {}) {
  const client = makeClient(options)
  return createTool({
    id: 'list_businesses',
    description: DESCRIPTIONS.list_businesses,
    inputSchema: listBusinessesSchema,
    execute: async () => client.listBusinesses(),
  })
}

/** search_reviews: search the reviews of one business, newest first. Read-only. */
export function createSearchReviewsTool(options: GradesToolsOptions = {}) {
  const client = makeClient(options)
  return createTool({
    id: 'search_reviews',
    description: DESCRIPTIONS.search_reviews,
    inputSchema: searchReviewsSchema,
    execute: async (input) => client.searchReviews(input),
  })
}

/** review_summary: review totals of one business for a period of up to 366 days. Read-only. */
export function createReviewSummaryTool(options: GradesToolsOptions = {}) {
  const client = makeClient(options)
  return createTool({
    id: 'review_summary',
    description: DESCRIPTIONS.review_summary,
    inputSchema: reviewSummarySchema,
    execute: async (input) => client.reviewSummary(input),
  })
}

/** draft_reply: a suggested reply to one review. Nothing is saved or posted. */
export function createDraftReplyTool(options: GradesToolsOptions = {}) {
  const client = makeClient(options)
  return createTool({
    id: 'draft_reply',
    description: DESCRIPTIONS.draft_reply,
    inputSchema: draftReplySchema,
    execute: async (input) => client.draftReply(input),
  })
}

/** send_review_request: emails one real customer a review request. Only after the user confirms. */
export function createSendReviewRequestTool(options: GradesToolsOptions = {}) {
  const client = makeClient(options)
  return createTool({
    id: 'send_review_request',
    description: DESCRIPTIONS.send_review_request,
    inputSchema: sendReviewRequestSchema,
    requireApproval: Boolean(options.requireApprovalToSend),
    execute: async (input) => client.sendReviewRequest(input),
  })
}

function readTools(options: GradesToolsOptions) {
  return {
    list_businesses: createListBusinessesTool(options),
    search_reviews: createSearchReviewsTool(options),
    review_summary: createReviewSummaryTool(options),
  }
}

function writeTools(options: GradesToolsOptions) {
  return {
    draft_reply: createDraftReplyTool(options),
    send_review_request: createSendReviewRequestTool(options),
  }
}

export type GradesReadTools = ReturnType<typeof readTools>
export type GradesTools = GradesReadTools & ReturnType<typeof writeTools>

/**
 * The Grades.com tools for a Mastra `Agent`, keyed by tool name, sharing one API client.
 *
 * Returns list_businesses, search_reviews, review_summary, draft_reply and send_review_request, or only the
 * first three with `readOnly: true`. Every tool resolves to a plain object; when something goes wrong, to
 * `{ error }` with a message that is safe to show to the user.
 */
export function createGradesTools(options: GradesToolsOptions & { readOnly: true }): GradesReadTools
export function createGradesTools(options?: GradesToolsOptions & { readOnly?: false }): GradesTools
export function createGradesTools(options: GradesToolsOptions): GradesTools | GradesReadTools
export function createGradesTools(options: GradesToolsOptions = {}): GradesTools | GradesReadTools {
  const shared: GradesToolsOptions = { ...options, client: makeClient(options) }
  const tools = readTools(shared)
  return options.readOnly ? tools : { ...tools, ...writeTools(shared) }
}
