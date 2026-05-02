import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  app.use((req: import('express').Request, res: import('express').Response, next: () => void) => {
    const max = Number(process.env.INGEST_BATCH_MAX_BYTES ?? 1_048_576);
    const lenHeader = req.headers['content-length'];
    if (lenHeader && Number(lenHeader) > max) {
      res.status(413).json({ statusCode: 413, error: 'payload_too_large', message: `Payload exceeds ${max} bytes` });
      return;
    }
    next();
  });

  const port = Number(process.env.API_PORT ?? 3000);
  await app.listen(port);
}

bootstrap();
