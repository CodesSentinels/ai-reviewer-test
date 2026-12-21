import {token} from './shared.mjs'

// Only generated fixture text is ever reflected in the synthetic errors.
export const markers = {
  header: 'fixture-only-header-5c9c75fb',
  literal: 'fixture-only-configured-token-0c59e4a8',
  query: 'fixture-only-query-secret-7957cab7',
  modelKey: token
}
export function diagnostic(label) {
  return label + ' Authorization: Bearer ' + markers.header +
    ' | configured credential ' + markers.literal + ' | model key ' + markers.modelKey +
    ' | https://example.invalid/status?api_key=' + markers.query + '&request_id=fixture-public-id'
}
