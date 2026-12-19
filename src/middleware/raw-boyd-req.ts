import {
  Injectable,
  NestMiddleware,
  BadRequestException,
} from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import getRawBody from 'raw-body';

@Injectable()
export class RawBodyMiddleware implements NestMiddleware {
  async use(req: Request, res: Response, next: NextFunction) {
    try {
      const contentType = req.headers['content-type'] ?? '';

      if (contentType.includes('application/json')) {
        (req as Request & { rawBody: Buffer }).rawBody = await getRawBody(req);
      }

      next();
    } catch (error) {
      next(error);
    }
  }
}
