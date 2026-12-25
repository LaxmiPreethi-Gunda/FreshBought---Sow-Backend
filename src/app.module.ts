import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { UsersModule } from './modules/users/users.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { AddressesModule } from './modules/addresses/addresses.module.js';
import { OAuthModule } from './modules/auth/auth.module.js';
import { createAuth } from './lib/auth.js';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { RawBodyMiddleware } from './middleware/raw-boyd-req.js';
import { DatabaseService } from './database/database.service.js';
import { DatabaseModule } from './database/database.module.js';
import { RbacModule } from './modules/rbac/rbac.module.js';
import { PublicModule } from './modules/public/public.module.js';
import { SupportModule } from './modules/support/support.module.js';
import { ProductsModule } from './modules/products/products.module.js';
import { WorkerInvitationsModule } from './modules/worker-invitations/worker-invitations.module.js';
import { WorkerStaffModule } from './modules/worker-staff/worker-staff.module.js';
import { CatalogueModule } from './modules/catalogue/catalogue.module.js';
import { CatalogueAdminModule } from './modules/catalogue-admin/admin.module.js';
import { CartModule } from './modules/cart/cart.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { ReservationsModule } from './modules/reservations/reservations.module.js';
import { FulfilmentModule } from './modules/fulfilment/fulfilment.module.js';
export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'freshbought-backend',
    }),
    UsersModule,
    AdminModule,
    PaymentsModule,
    AddressesModule,
    OAuthModule,
    RbacModule,
    AuthModule.forRootAsync({
      imports: [DatabaseModule],
      inject: [DatabaseService],
      useFactory: (databaseService: DatabaseService) => ({
        auth: createAuth(databaseService.pool, databaseService.query),
        bodyParser: {
          json: { limit: '2mb' },
          urlencoded: { limit: '2mb', extended: true },
          rawBody: true,
        },
      }),
    }),
    PublicModule,
    SupportModule,
    ProductsModule,
    WorkerInvitationsModule,
    WorkerStaffModule,
    //Ported from freshbought-api
    CatalogueModule,
    CatalogueAdminModule,
    CartModule,
    //Ported from freshbought-inventory-fulfilment
    InventoryModule,
    ReservationsModule,
    FulfilmentModule,
    OrdersModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RawBodyMiddleware).forRoutes('webhooks/*');
  }
}
