import {reserve} from '../stock'

test('reserve rejects when stock is short', () => {
  const skus = [{id: 'a', stock: 1}]
  expect(reserve(skus, 'a', 2)).toBe(false)
})
