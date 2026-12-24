import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    bodyParser: false,
  });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableCors({
    // Temporary: reflect any request origin so login/signup work from all origins.
    origin: true,
    credentials: true,
  });
  await app.listen(process.env.PORT ?? 5000);
}
await bootstrap();
