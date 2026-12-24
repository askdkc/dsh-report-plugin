/** Errors raised by the A2UI renderer. */
export class A2uiError extends Error {
  /**
   * @param {string} code - A2UI error code.
   * @param {string} message - human-readable detail.
   */
  constructor(code, message) {
    super(message)
    this.name = 'A2uiError'
    this.code = code
  }
}

/** An expression could not be evaluated against the data model or catalog. */
export class ExpressionError extends A2uiError {
  /** @param {string} message - what failed. */
  constructor(message) {
    super('EXPRESSION_ERROR', message)
    this.name = 'ExpressionError'
  }
}
