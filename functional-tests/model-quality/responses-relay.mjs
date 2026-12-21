import {createHash} from 'node:crypto'

const endpoint = 'https://api.openai.com/v1/responses'
const model = 'gpt-5.4-mini-2026-03-17'
const maxFileReviews = 2
export const maxFixtureRequests = 8

export function digestPrompt({input, instructions}) {
  if (typeof input !== 'string' || typeof instructions !== 'string' ||
      input.length > 40_000 || instructions.length > 8_000) return null
  const stableInstructions = instructions.replace(/^Current date: \d{4}-\d{2}-\d{2}$/m, 'Current date: <date>')
  return createHash('sha256').update(JSON.stringify([input, stableInstructions])).digest('hex')
}

function error(status, message) {
  return {status, body: {error: {message, type: 'invalid_request_error'}}}
}

export function createResponsesRelay({digests, apiKey, transport = globalThis.fetch}) {
  const attempts = new Set()
  const completed = new Set()

  async function respond(file, request) {
    if (request.previous_response_id || !Object.hasOwn(digests, file) ||
        digestPrompt(request) !== digests[file]) {
      return error(422, 'Review prompt differs from the approved synthetic fixture')
    }
    if (attempts.has(file) || attempts.size >= maxFileReviews) {
      return error(429, 'Review exceeded the per-file provider request limit')
    }
    attempts.add(file)
    const body = {
      model,
      input: request.input,
      instructions: request.instructions,
      max_output_tokens: 2_048,
      reasoning: {effort: 'low'},
      store: false,
    }
    try {
      const response = await transport(endpoint, {method: 'POST', redirect: 'error',
        headers: {authorization: 'Bearer ' + apiKey, 'content-type': 'application/json'},
        body: JSON.stringify(body), signal: AbortSignal.timeout(22_000)})
      console.log(JSON.stringify({file, providerHttpStatus: response.status}))
      if (!response.ok) return error(response.status, 'Provider returned an HTTP error during the fixture')
      const result = await response.json()
      if (result.status !== 'completed' || !Array.isArray(result.output)) {
        return error(502, 'Provider did not complete the fixture review')
      }
      completed.add(file)
      return {status: 200, body: result}
    } catch {
      return error(502, 'Provider transport failed during the fixture')
    }
  }

  return {respond, attempts, completed}
}
