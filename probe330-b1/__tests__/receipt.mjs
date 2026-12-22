import assert from 'node:assert/strict'
import {test} from 'node:test'
import {receiptSubtotal} from '../receipt.mjs'

test('B1_TEST_DIRECTORY_CONTENT', () => assert.equal(receiptSubtotal(500), 450))
