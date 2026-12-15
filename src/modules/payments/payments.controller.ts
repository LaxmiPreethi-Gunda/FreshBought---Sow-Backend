
import {
  Controller,
  Post,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';

import { PaymentsService } from './payments.service.js';

// Replace AuthGuard with your existing auth guard.

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
  ) {}

  @Post('checkout/:orderId')
  async checkout(
    @Param('orderId') orderId: string,
    @Req() req: Request,
  ) {
    // Assumes auth middleware attaches req.user.
    const userId = (req as any).user.user_id || 'testing_Id';

    return this.paymentsService.createCheckout(
      orderId,
      userId,
    );
  }
}
