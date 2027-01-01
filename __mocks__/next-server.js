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
  constructor(body = null, opts = {}) {
    this.body = body;
    this.status = opts.status || 200;
    this.headers = new Headers(opts.headers || {});
  }

  async arrayBuffer() {
    if (this.body == null) {
      return new ArrayBuffer(0);
    }
    if (this.body instanceof ArrayBuffer) {
      return this.body;
    }
    if (ArrayBuffer.isView(this.body)) {
      return this.body.buffer.slice(
        this.body.byteOffset,
        this.body.byteOffset + this.body.byteLength,
      );
    }
    const encoded = new TextEncoder().encode(String(this.body));
    return encoded.buffer.slice(
      encoded.byteOffset,
      encoded.byteOffset + encoded.byteLength,
    );
  }

  static json(body, opts = {}) {
    return {
      json: async () => body,
      status: opts.status || 200,
      headers: new Headers(opts.headers || {}),
    };
  }
}

module.exports = { NextRequest, NextResponse };
