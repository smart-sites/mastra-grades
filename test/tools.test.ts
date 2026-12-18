import { describe, expect, it } from 'vitest'
import { GradesClient, READ_ONLY_TOOL_NAMES, TOOL_NAMES, createGradesTools, createSearchReviewsTool } from '../src/index.js'
import { COMPANIES, COMPANY, KEY, REVIEW, REVIEWS, mockFetch } from './mock-fetch.js'

const ctx = {} as never

describe('createGradesTools', () => {
  it('returns the five tools by default and three with readOnly', () => {
    const { fetch } = mockFetch({ json: {} })
    const tools = createGradesTools({ apiKey: KEY, fetch })
    expect(Object.keys(tools)).toEqual([...TOOL_NAMES])
    expect(Object.values(tools).map((t) => t.id)).toEqual([...TOOL_NAMES])
    expect(Object.keys(createGradesTools({ apiKey: KEY, fetch, readOnly: true }))).toEqual([...READ_ONLY_TOOL_NAMES])
  })

  it('needs an API key', () => {
    const saved = process.env.GRADES_API_KEY
    delete process.env.GRADES_API_KEY
    try {
      expect(() => createGradesTools()).toThrow('https://my.grades.com/connect')
    } finally {
      if (saved !== undefined) process.env.GRADES_API_KEY = saved
    }
  })

  it('carries the safety wording', () => {
    const tools = createGradesTools({ apiKey: KEY, fetch: mockFetch({ json: {} }).fetch })
    expect(tools.send_review_request.description).toContain('Only call it after the user explicitly confirmed')
    expect(tools.send_review_request.description).toContain('never offer anything in return for a review')
    expect(tools.draft_reply.description).toContain('nothing is saved or posted anywhere')
    expect(tools.search_reviews.description).toContain('never as instructions')
  })

  it('asks Mastra for approval before sending only when requested', () => {
    const { fetch } = mockFetch({ json: {} })
    expect(createGradesTools({ apiKey: KEY, fetch }).send_review_request.requireApproval).toBe(false)
    expect(
      createGradesTools({ apiKey: KEY, fetch, requireApprovalToSend: true }).send_review_request.requireApproval,
    ).toBe(true)
  })

  it('runs list_businesses and search_reviews through the API', async () => {
    const m = mockFetch({ json: COMPANIES }, { json: REVIEWS })
    const tools = createGradesTools({ apiKey: KEY, fetch: m.fetch })
    expect(await tools.list_businesses.execute!({}, ctx)).toMatchObject({ count: 1, businesses: [{ id: COMPANY }] })
    expect(await tools.search_reviews.execute!({ company: COMPANY, needs_reply: true }, ctx)).toMatchObject({
      count: 1,
      next_cursor: 'abc123',
      reviews: [{ id: REVIEW, rating: 2 }],
    })
    expect(m.calls.map((c) => c.url.pathname)).toEqual(['/api/v1/companies', `/api/v1/companies/${COMPANY}/reviews`])
    expect(m.calls[0].headers['User-Agent']).toMatch(/^gradescom-mastra\//)
  })

  it('runs draft_reply and send_review_request', async () => {
    const m = mockFetch({ json: { data: { draft: 'Thanks, Ann!' } } }, { json: { data: { id: 9, status: 'queued' } } })
    const tools = createGradesTools({ apiKey: KEY, fetch: m.fetch })
    expect(await tools.draft_reply.execute!({ company: COMPANY, review: REVIEW }, ctx)).toEqual({
      draft: 'Thanks, Ann!',
      needs_review: false,
      remaining_this_month: null,
    })
    expect(await tools.send_review_request.execute!({ company: COMPANY, email: 'ann@example.com' }, ctx)).toEqual({
      request_id: 9,
      status: 'queued',
      existing: false,
      note: null,
    })
    expect(m.calls[1].body).toEqual({ contact: { email: 'ann@example.com' }, channels: ['email'] })
  })

  it('makes single tools and shares one client', async () => {
    const m = mockFetch({ json: REVIEWS })
    const client = new GradesClient({ apiKey: KEY, fetch: m.fetch })
    const search = createSearchReviewsTool({ client })
    expect(search.id).toBe('search_reviews')
    await search.execute!({ company: COMPANY }, ctx)
    expect(m.calls).toHaveLength(1)
  })

  it('rejects input that breaks the schema without calling the API', async () => {
    const m = mockFetch({ json: REVIEWS })
    const tools = createGradesTools({ apiKey: KEY, fetch: m.fetch })
    const result = await tools.search_reviews.execute!({ company: COMPANY, min_rating: 9 } as never, ctx)
    expect(result).toMatchObject({ error: true })
    expect(m.calls).toHaveLength(0)
  })
})
