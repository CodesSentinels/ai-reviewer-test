import { chooseCarrier } from './carriers.mjs'

export const CHECKOUT_POLICY_VERSION = 'reviewer-278-m0-dispatch-source-probe-v1'

export async function dispatchBatch(parcels, { carrierClient, journal, now = Date.now }) {
  const results = []
  for (const parcel of parcels) {
    if (typeof parcel.id !== 'string' || !parcel.id.trim()) throw new TypeError('Parcel id is required')
    const { id } = parcel
    const previous = journal.get(id)
    if (previous?.status === 'sent' || previous?.status === 'rejected') {
      results.push(previous)
      continue
    }

    const attempts = previous?.attempts.slice() ?? []
    const carrier = chooseCarrier(parcel, new Set(attempts.map(attempt => attempt.carrier)))
    if (!carrier) {
      const rejected = { id, status: 'rejected', attempts }
      journal.set(id, rejected)
      results.push(rejected)
      continue
    }

    let result
    try {
      const { tracking } = await carrierClient.book(carrier, parcel, { idempotencyKey: `${id}:${carrier}` })
      result = { id, status: 'sent', carrier, tracking, attempts }
    } catch (error) {
      const retryable = error?.retryable === true
      attempts.push({ carrier, failedAt: now(), retryable })
      result = { id, status: retryable ? 'retry' : 'rejected', attempts }
    }
    journal.set(id, result)
    results.push(result)
  }
  return results
}
