import {formatYuan, toCents} from './money'

test('toCents', () => {
  expect(toCents(1.23)).toBe(123)
})

test('formatYuan', () => {
  expect(formatYuan(123)).toBe('1.23')
})
