class NextRequest {
  constructor(input) {
    if (input && input.url) {
      this.url = input.url;
    } else {
      this.url = String(input || 'http://localhost');
    }
  }
  async json() {
    return {};
  }
}

class NextResponse {
  constructor(body, opts = {}) {
    this._body = body;
    this.status = opts.status || 200;
    this.headers = opts.headers || {};
  }
  async text() {
    return typeof this._body === 'string' ? this._body : String(this._body ?? '');
  }
  async json() {
    return typeof this._body === 'string' ? JSON.parse(this._body) : this._body;
  }
  static json(body, opts = {}) {
    return {
      json: async () => body,
      status: opts.status || 200,
      headers: opts.headers || {}
    };
  }
}

module.exports = { NextRequest, NextResponse };

