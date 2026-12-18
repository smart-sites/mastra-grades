/** End to end through a Mastra Agent, with a scripted model and a fake Grades.com API. */
import { describe, expect, it } from 'vitest'
import { Agent } from '@mastra/core/agent'
import { MockLanguageModelV4 } from 'ai/test'
import { createGradesTools } from '../src/index.js'
import { COMPANIES, KEY, mockFetch } from './mock-fetch.js'

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 5, text: 5, reasoning: 0 },
}

describe('Mastra Agent', () => {
  it('calls list_businesses and answers from the result', async () => {
    const m = mockFetch({ json: COMPANIES })
    const prompts: unknown[] = []
    let step = 0
    const model = new MockLanguageModelV4({
      doGenerate: async (call) => {
        step++
        prompts.push(call.prompt)
        if (step === 1) {
          return {
            content: [{ type: 'tool-call', toolCallId: 'c1', toolName: 'list_businesses', input: '{}' }],
            finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
            usage,
            warnings: [],
          } as never
        }
        return {
          content: [{ type: 'text', text: 'You have one business: Sample Dental.' }],
          finishReason: { unified: 'stop', raw: 'stop' },
          usage,
          warnings: [],
        } as never
      },
    })
    const agent = new Agent({
      id: 'reviews-agent',
      name: 'Reviews Agent',
      instructions: 'Help with reviews.',
      model: model as never,
      tools: createGradesTools({ apiKey: KEY, fetch: m.fetch, readOnly: true }),
    })
    const result = await agent.generate('Which businesses can I see?', { maxSteps: 3 } as never)
    expect(result.text).toBe('You have one business: Sample Dental.')
    expect(m.calls).toHaveLength(1)
    expect(JSON.stringify(prompts[1])).toContain('Sample Dental')
  })
})

describe('Mastra tool approval', () => {
  it('does not email the customer while approval is pending', async () => {
    const m = mockFetch({ json: { data: { id: 1, status: 'queued' } } })
    const model = new MockLanguageModelV4({
      doGenerate: async () =>
        ({
          content: [
            {
              type: 'tool-call',
              toolCallId: 'c1',
              toolName: 'send_review_request',
              input: JSON.stringify({ company: '4b2551e3-0000-4000-8000-000000000001', email: 'ann@example.com' }),
            },
          ],
          finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
          usage,
          warnings: [],
        }) as never,
    })
    const agent = new Agent({
      id: 'reviews-agent',
      name: 'Reviews Agent',
      instructions: 'Help with reviews.',
      model: model as never,
      tools: createGradesTools({ apiKey: KEY, fetch: m.fetch, requireApprovalToSend: true }),
    })
    const result = (await agent.generate('Ask Ann for a review.', { maxSteps: 2 } as never)) as { finishReason?: string }
    expect(m.calls).toHaveLength(0)
    expect(result.finishReason).toBe('suspended')
  })
})
