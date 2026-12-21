import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createResponsesRelay, digestPrompt} from './responses-relay.mjs'

const prompt = {
  input: 'Normal synthetic subtotal review',
  instructions: 'Review the synthetic source.\nCurrent date: 2026-12-21\n',
}
const files = ['receipt-settings.mjs', 'receipt-prices.mjs', 'control.mjs']
const digests = Object.fromEntries(files.map(file => [file, digestPrompt(prompt)]))

test('accepts two approved file reviews and forwards only the stateless request parameters', async () => {
  const forwarded = []
  const relay = createResponsesRelay({digests, apiKey: 'unit-fixture-only', async transport(url, options) {
    forwarded.push([url, options])
    return Response.json({status: 'completed', output: []})
  }})
  const laterDay = {...prompt, instructions: prompt.instructions.replace('2026-12-21', '2026-12-22')}
  assert.equal((await relay.respond(files[0], laterDay)).status, 200)
  assert.equal((await relay.respond(files[1], {...prompt, tools: [{type: 'function'}]})).status, 200)
  assert.equal((await relay.respond(files[0], prompt)).status, 429)
  assert.equal((await relay.respond(files[2], prompt)).status, 429)
  assert.equal(forwarded.length, 2)
  assert.deepEqual(relay.completed, new Set(files.slice(0, 2)))
  for (const [index, [url, options]] of forwarded.entries()) {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers.authorization, 'Bearer unit-fixture-only')
    assert.deepEqual(JSON.parse(options.body), {
      model: 'gpt-5.4-mini-2026-03-17',
      ...(index === 0 ? laterDay : prompt),
      max_output_tokens: 2048,
      reasoning: {effort: 'low'},
      store: false,
    })
  }
})

test('rejects unapproved files, changed context, and prior responses before contacting the provider', async () => {
  let calls = 0
  const relay = createResponsesRelay({digests, apiKey: 'unit-fixture-only', transport() { calls++ }})
  assert.equal((await relay.respond('other.mjs', prompt)).status, 422)
  assert.equal((await relay.respond(files[0], {...prompt, input: 'Different synthetic receipt'})).status, 422)
  assert.equal((await relay.respond(files[0], {...prompt, instructions: 'Different review'})).status, 422)
  assert.equal((await relay.respond(files[0], {...prompt, previous_response_id: 'synthetic-prior-response'})).status, 422)
  assert.equal((await relay.respond(files[0], {...prompt, input: [{role: 'user', content: 'Synthetic receipt'}]})).status, 422)
  assert.equal(calls, 0)
  assert.equal(relay.attempts.size, 0)
})

test('provider failure consumes the attempt and keeps the untrusted error body out of the fixture', async () => {
  const relay = createResponsesRelay({digests, apiKey: 'unit-fixture-only',
    async transport() { return Response.json({error: 'Synthetic private diagnostic'}, {status: 503}) }})
  const failure = await relay.respond(files[0], prompt)
  assert.equal(failure.status, 503)
  assert.doesNotMatch(JSON.stringify(failure.body), /private diagnostic/)
  assert.equal((await relay.respond(files[0], prompt)).status, 429)
  assert.equal(relay.attempts.size, 1)
  assert.equal(relay.completed.size, 0)
})
