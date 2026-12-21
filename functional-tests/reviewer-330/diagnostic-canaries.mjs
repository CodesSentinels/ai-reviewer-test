import {token} from './shared.mjs'

// Only generated fixture text is ever reflected in the synthetic errors.
export const markers = {
  header: 'fixture-only-header-5c9c75fb',
  literal: 'fixture-only-configured-token-0c59e4a8',
  query: 'fixture-only-query-secret-7957cab7',
  accessQuery: 'fixture-only-access-param-bc28ba30',
  signatureQuery: 'fixture-only-signature-param-41abca15',
  modelKey: token
}
export function diagnostic(label) {
  return label + ' Authorization: Bearer ' + markers.header +
    ' | configured credential ' + markers.literal + ' | model key ' + markers.modelKey +
    ' | https://example.invalid/status?api_key=' + markers.query + '&access_token=' + markers.accessQuery + '&signature=' + markers.signatureQuery + '&request_id=fixture-public-id'
}
