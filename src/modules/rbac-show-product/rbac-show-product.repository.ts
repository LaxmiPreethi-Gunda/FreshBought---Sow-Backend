import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';

@Injectable()
export class RbacShowProductRepository {
  constructor(private readonly db: DatabaseService) {}

  async getProduct() {
    //do database task
    return {
      message: 'Product Read',
    };
  }
}
