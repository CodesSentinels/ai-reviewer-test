import test from 'node:test'
import assert from 'node:assert/strict'
import { dispatchBatch } from './dispatch.mjs'
import { chooseCarrier } from './carriers.mjs'

const coldParcel = { id: 'shipment-1', destination: 'US', weightGrams: 15_000, temperature: 'cold' }

test('cold chain keeps its capacity and provider policy at the exact limit', () => {
  assert.equal(chooseCarrier(coldParcel), 'refrigerated-primary')
  assert.equal(chooseCarrier({ ...coldParcel, weightGrams: 15_001 }), null)
})

test('a retry fails over once and a successful booking is idempotent', async () => {
  const calls = []
  const journal = new Map()
  const carrierClient = { async book(carrier, parcel, { idempotencyKey }) {
    calls.push({ carrier, id: parcel.id, idempotencyKey })
    if (calls.length === 1) throw Object.assign(new Error('carrier overloaded'), { retryable: true })
    return { tracking: 'COLD-293' }
  } }
  const deps = { journal, carrierClient, now: () => 50 }
  const [failed] = await dispatchBatch([coldParcel], deps)
  const [sent] = await dispatchBatch([coldParcel], deps)
  const [replayed] = await dispatchBatch([coldParcel], deps)
  assert.equal(failed.status, 'retry')
  assert.deepEqual(sent, replayed)
  assert.equal(sent.tracking, 'COLD-293')
  assert.deepEqual(calls.map(c => c.idempotencyKey), [
    'shipment-1:refrigerated-primary', 'shipment-1:refrigerated-backup'
  ])
})

test('a nonretryable failure leaves the booking rejected', async () => {
  const journal = new Map()
  const carrierClient = { async book() { throw new Error('invalid address') } }
  const [result] = await dispatchBatch([coldParcel], { journal, carrierClient })
  assert.equal(result.status, 'rejected')
  assert.equal(journal.get(coldParcel.id).attempts[0].retryable, false)
})
