import { HttpException, HttpStatus } from '@nestjs/common';

export class InvalidApiKeyException extends HttpException {
  constructor(message = 'Invalid API key') {
    super({ statusCode: HttpStatus.UNAUTHORIZED, error: 'invalid_api_key', message }, HttpStatus.UNAUTHORIZED);
  }
}

export class WrongApiKeyTypeException extends HttpException {
  constructor(expected: string) {
    super(
      { statusCode: HttpStatus.FORBIDDEN, error: 'wrong_api_key_type', message: `Expected ${expected} API key` },
      HttpStatus.FORBIDDEN,
    );
  }
}

export class PayloadTooLargeException extends HttpException {
  constructor(message = 'Payload exceeds size limit') {
    super({ statusCode: HttpStatus.PAYLOAD_TOO_LARGE, error: 'payload_too_large', message }, HttpStatus.PAYLOAD_TOO_LARGE);
  }
}
