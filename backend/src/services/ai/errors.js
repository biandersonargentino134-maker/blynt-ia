export class AIError extends Error {
  constructor(message, { status = 502, code = 'AI_UPSTREAM_ERROR' } = {}) {
    super(message);
    this.name = 'AIError';
    this.status = status;
    this.code = code;
  }
}
