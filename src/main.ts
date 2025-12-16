import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Enable CORS for frontend
  app.enableCors({
    origin: true, // Allow all origins in development, configure for production
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  const startPort = parseInt(process.env.PORT ?? '3000', 10);
  let port = startPort;
  let serverStarted = false;

  while (!serverStarted) {
    try {
      await app.listen(port);
      console.log(`Application is running on port ${port}`);
      serverStarted = true;
    } catch (error: unknown) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'EADDRINUSE'
      ) {
        console.log(
          `Port ${port} is already in use, trying port ${port + 1}...`,
        );
        port++;
      } else {
        throw error;
      }
    }
  }
}
bootstrap().catch((error) => {
  console.error('Failed to start application:', error);
  process.exit(1);
});
