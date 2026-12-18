/**
 * Client for the Grades.com Reviews API: businesses, reviews, summaries, reply drafts, review requests.
 *
 * Framework-free on purpose: every method resolves to a plain object, and on failure to an object with
 * one key, `error`, holding a message that is safe to show to the user (it never contains the API key).
 */

export const BASE_URL = 'https://app.grades.com/api/v1'
export const TIMEOUT_MS = 60_000
export const KEY_MESSAGE = 'Add a valid Grades.com API key. Create one at https://my.grades.com/connect.'

/** A message that is safe to show to the user. Never contains the API key. */
export class GradesError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GradesError'
  }
}

export interface GradesClientOptions {
  /** Grades.com API key. Defaults to the `GRADES_API_KEY` environment variable. */
  apiKey?: string
  /** A `fetch` implementation, for tests or custom agents. Defaults to the global `fetch`. */
  fetch?: typeof fetch
  /** Request timeout in milliseconds. Defaults to 60 seconds. */
  timeoutMs?: number
  /** User-Agent header sent with each call (Node.js only; browsers set their own). */
  userAgent?: string
}

export type ErrorResult = { error: string }
type Json = Record<string, unknown>

export interface Business {
  id: string | null
  name: string | null
  location: string | null
  city: string | null
  website: string | null
}

export interface Review {
  id: string | null
  site: string | null
  rating: number | null
  recommendation: unknown
  author: string | null
  text: string | null
  /** Why a text is missing, when the review site does not allow showing it here. */
  note: string | null
  published_at: string | null
  url: string | null
  reply: string | null
  needs_reply: boolean | null
}

export interface SearchReviewsArgs {
  company: string
  query?: string | null
  needs_reply?: boolean | null
  min_rating?: number | null
  max_rating?: number | null
  published_from?: string | null
  published_to?: string | null
  limit?: number | null
  cursor?: string | null
}

export interface ReviewSummaryArgs {
  company: string
  from_date: string
  to_date: string
}

export interface DraftReplyArgs {
  company: string
  review: string
  instructions?: string | null
}

export interface SendReviewRequestArgs {
  company: string
  email: string
  name?: string | null
  external_ref?: string | null
  delay_minutes?: number | null
}

const UUID_RE = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i

/** IDs go into the URL path, so only a real UUID is accepted. */
function uuidParam(value: unknown, label: string): string {
  const text = String(value ?? '').trim().replace(/^\{(.*)\}$/, '$1').replace(/^urn:uuid:/i, '')
  if (!UUID_RE.test(text)) {
    throw new GradesError(`${label} must be an ID such as 4b2551e3-0000-4000-8000-000000000000.`)
  }
  const hex = text.replace(/-/g, '').toLowerCase()
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function dateParam(value: unknown, label: string): string | null {
  const text = String(value ?? '').trim()
  if (!text) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (match) {
    const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
    const date = new Date(Date.UTC(y, m - 1, d))
    if (date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d) return text
  }
  throw new GradesError(`${label} must be a date such as 2026-12-01.`)
}

function intParam(value: unknown, label: string, low: number, high: number): number | null {
  if (value === null || value === undefined || value === '') return null
  const number = typeof value === 'number' ? value : Number(String(value).trim())
  if (typeof value === 'boolean' || Number.isNaN(number)) {
    throw new GradesError(`${label} must be a number from ${low} to ${high}.`)
  }
  if (number < low || number > high || !Number.isInteger(number)) {
    throw new GradesError(`${label} must be a whole number from ${low} to ${high}.`)
  }
  return number
}

function str(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value)
}

function readEnvKey(): string | undefined {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
  return env?.GRADES_API_KEY
}

/**
 * Calls the Grades.com Reviews API with one API key.
 *
 * Reads the reviews of the businesses the key can reach, summarizes them, drafts replies (nothing is
 * saved or posted) and sends review request emails.
 */
export class GradesClient {
  readonly #apiKey: string
  readonly #fetch: typeof fetch
  readonly #timeoutMs: number
  readonly #userAgent: string | undefined

  constructor(options: GradesClientOptions = {}) {
    const key = options.apiKey ?? readEnvKey()
    if (!(key ?? '').trim()) throw new Error(KEY_MESSAGE)
    this.#apiKey = String(key)
    const fetchImpl = options.fetch ?? globalThis.fetch
    if (typeof fetchImpl !== 'function') {
      throw new Error('No fetch implementation found. Use Node.js 18 or later, or pass { fetch }.')
    }
    this.#fetch = fetchImpl
    this.#timeoutMs = options.timeoutMs ?? TIMEOUT_MS
    this.#userAgent = options.userAgent
  }

  /** Never shows the key when the client is logged or inspected. */
  toJSON(): Json {
    return { baseUrl: BASE_URL }
  }

  async #call(method: 'GET' | 'POST', path: string, opts: { params?: Json; body?: Json } = {}): Promise<Json> {
    const key = this.#apiKey.trim()
    // eslint-disable-next-line no-control-regex
    if (!key || !/^[\x21-\x7e]+$/.test(key)) throw new GradesError(KEY_MESSAGE)

    const url = new URL(BASE_URL + path)
    for (const [name, value] of Object.entries(opts.params ?? {})) {
      if (value !== null && value !== undefined) url.searchParams.set(name, String(value))
    }
    const headers: Record<string, string> = {
      Authorization: `Bearer ${key}`,
      Accept: 'application/json',
    }
    if (this.#userAgent) headers['User-Agent'] = this.#userAgent
    if (opts.body) headers['Content-Type'] = 'application/json'

    let response: Response
    try {
      response = await this.#fetch(url.toString(), {
        method,
        headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        redirect: 'manual',
        signal: AbortSignal.timeout(this.#timeoutMs),
      })
    } catch (err) {
      const name = (err as { name?: string } | null)?.name
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new GradesError('Grades.com took too long to answer. Please try again.')
      }
      throw new GradesError('Could not reach Grades.com. Please try again.')
    }

    let data: unknown = null
    try {
      data = await response.json()
    } catch {
      data = null
    }
    const isObject = typeof data === 'object' && data !== null && !Array.isArray(data)
    if (response.status >= 200 && response.status < 300) {
      if (!isObject) {
        throw new GradesError('Grades.com sent an answer this tool could not read. Please try again.')
      }
      return data as Json
    }

    let detail = ''
    if (isObject) {
      const obj = data as Json
      detail = String(obj.detail || obj.title || '').slice(0, 500)
    }
    if (response.status === 429) {
      const wait = String(response.headers.get('Retry-After') ?? '')
      detail = detail || 'Too many requests.'
      if (/^\d+$/.test(wait)) detail += ` Try again in ${wait} seconds.`
    }
    throw new GradesError(`${detail || 'The request did not work.'} (Grades.com, error ${response.status})`)
  }

  async #safely<T>(work: () => Promise<T>): Promise<T | ErrorResult> {
    try {
      return await work()
    } catch (err) {
      if (err instanceof GradesError) return { error: err.message }
      return { error: 'Something went wrong while calling Grades.com. Please try again.' }
    }
  }

  /** List the businesses (locations) the API key can reach. */
  listBusinesses(): Promise<{ businesses: Business[]; count: number } | ErrorResult> {
    return this.#safely(async () => {
      const result = await this.#call('GET', '/companies')
      const rows = Array.isArray(result.data) ? (result.data as Json[]) : []
      const businesses = rows.map((row) => ({
        id: str(row.uuid),
        name: str(row.name),
        location: str(row.location_nickname),
        city: str(((row.address as Json | null) ?? {}).city),
        website: str(row.website),
      }))
      return { businesses, count: businesses.length }
    })
  }

  /** Search the customer reviews of one business, newest first. */
  searchReviews(
    args: SearchReviewsArgs,
  ): Promise<{ reviews: Review[]; count: number; next_cursor: string } | ErrorResult> {
    return this.#safely(async () => {
      const companyId = uuidParam(args.company, 'Business ID')
      const needsReply = args.needs_reply as unknown
      const params: Json = {
        s: String(args.query ?? '').trim().slice(0, 100) || null,
        min_rating: intParam(args.min_rating, 'Lowest rating', 1, 5),
        max_rating: intParam(args.max_rating, 'Highest rating', 1, 5),
        published_from: dateParam(args.published_from, 'From date'),
        published_to: dateParam(args.published_to, 'To date'),
        limit: intParam(args.limit, 'How many', 1, 100) || 25,
        cursor: String(args.cursor ?? '').trim() || null,
        needs_reply: needsReply === true || needsReply === 'true' || needsReply === 'True' || needsReply === 1
          ? 'true'
          : null,
      }
      const result = await this.#call('GET', `/companies/${companyId}/reviews`, { params })
      const rows = Array.isArray(result.data) ? (result.data as Json[]) : []
      const reviews = rows.map((row) => ({
        id: str(row.uuid),
        site: str(row.source_name),
        rating: typeof row.rating === 'number' ? row.rating : row.rating == null ? null : Number(row.rating),
        recommendation: row.recommendation ?? null,
        author: str(row.author),
        text: str(row.text),
        note: str(row.text_notice),
        published_at: str(row.published_at),
        url: str(row.external_url),
        reply: str(row.response_text),
        needs_reply: typeof row.needs_reply === 'boolean' ? row.needs_reply : null,
      }))
      const nextCursor = String(((result.meta as Json | null) ?? {}).next_cursor || '')
      return { reviews, count: reviews.length, next_cursor: nextCursor }
    })
  }

  /** Review totals of one business for a period of up to 366 days. */
  reviewSummary(args: ReviewSummaryArgs): Promise<Json | ErrorResult> {
    return this.#safely(async () => {
      const companyId = uuidParam(args.company, 'Business ID')
      const first = dateParam(args.from_date, 'First day')
      const last = dateParam(args.to_date, 'Last day')
      if (!first || !last) throw new GradesError('Enter the first and the last day, such as 2026-12-01.')
      if (first > last) throw new GradesError('The first day must be before the last day.')
      const result = await this.#call('GET', `/companies/${companyId}/stats/period`, {
        params: { from: first, to: last },
      })
      const data = result.data
      return typeof data === 'object' && data !== null && !Array.isArray(data) ? (data as Json) : {}
    })
  }

  /** A suggested reply to one review. Nothing is saved or posted. */
  draftReply(
    args: DraftReplyArgs,
  ): Promise<{ draft: string; needs_review: boolean; remaining_this_month: unknown } | ErrorResult> {
    return this.#safely(async () => {
      const companyId = uuidParam(args.company, 'Business ID')
      const reviewId = uuidParam(args.review, 'Review ID')
      const wishes = String(args.instructions ?? '').trim()
      if (wishes.length > 1000) throw new GradesError('Instructions can have at most 1,000 characters.')
      const result = await this.#call('POST', `/companies/${companyId}/reviews/${reviewId}/reply-draft`, {
        body: wishes ? { instructions: wishes } : {},
      })
      const data = ((result.data as Json | null) ?? {}) as Json
      if (!data.draft) throw new GradesError('The draft is not ready yet. Please try again in a minute.')
      return {
        draft: String(data.draft),
        needs_review: Boolean(data.needs_review),
        remaining_this_month: data.remaining_this_month ?? null,
      }
    })
  }

  /** Email one real customer a request to leave a review. */
  sendReviewRequest(
    args: SendReviewRequestArgs,
  ): Promise<{ request_id: unknown; status: unknown; existing: boolean; note: unknown } | ErrorResult> {
    return this.#safely(async () => {
      const companyId = uuidParam(args.company, 'Business ID')
      const address = String(args.email ?? '').trim()
      if (address.split('@').length !== 2 || /\s/.test(address) || address.length > 254) {
        throw new GradesError("Enter the customer's email address.")
      }
      const contact: Json = { email: address }
      const customer = String(args.name ?? '').trim()
      if (customer) contact.name = customer.slice(0, 255)
      // Email only: a text needs the customer's recorded consent, which this tool cannot check.
      const body: Json = { contact, channels: ['email'] }
      const ref = String(args.external_ref ?? '').trim()
      if (ref) {
        if (ref.length > 100) throw new GradesError('Reference can have at most 100 characters.')
        body.external_ref = ref
      }
      const delay = intParam(args.delay_minutes, 'Wait (minutes)', 0, 43200)
      if (delay) body.delay_minutes = delay
      const result = await this.#call('POST', `/companies/${companyId}/review-requests`, { body })
      const data = ((result.data as Json | null) ?? {}) as Json
      return {
        request_id: data.id ?? null,
        status: data.status ?? null,
        existing: Boolean(((result.meta as Json | null) ?? {}).existing),
        note: data.held_message ?? null,
      }
    })
  }
}
