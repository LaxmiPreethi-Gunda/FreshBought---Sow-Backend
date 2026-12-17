import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import getRawBody from 'raw-body';

@Injectable()
export class RawBodyMiddleware implements NestMiddleware {
	async use(req: Request, res: Response, next: NextFunction) {
		if (req.headers['content-type'] === 'application/json') {
			(req as Request & { rawBody: Buffer }).rawBody = await getRawBody(req);
		}
		next();
	}
}