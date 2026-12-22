import assert from 'node:assert/strict'
import {test} from 'node:test'
import {receiptSubtotal} from './receipt.mjs'

test('B1_TEST_SUFFIX_CONTENT', () => assert.equal(receiptSubtotal(1000), 950))
