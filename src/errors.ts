export type PoincareErrorCode =
  | 'DUPLICATE_NODE_ID'
  | 'DUPLICATE_EDGE_ID'
  | 'MISSING_EDGE_ENDPOINT'
  | 'UNKNOWN_INITIAL_FOCUS'
  | 'EMPTY_GRAPH'
  | 'INVALID_ID'
  | 'SESSION_ROOT_FILTERED'
  | 'UNKNOWN_FOCUS'
  | 'FOCUS_HIDDEN_HUB'
  | 'DESTROYED'
  | 'STYLE_INVALID'
  | 'INVALID_SCALE'

export class PoincareError extends Error {
  readonly code: PoincareErrorCode
  constructor(code: PoincareErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'PoincareError'
    this.code = code
  }
}

export class PoincareGraphError extends PoincareError {
  constructor(code: PoincareErrorCode, message?: string) {
    super(code, message)
    this.name = 'PoincareGraphError'
  }
}