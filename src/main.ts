import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  // HTTP not required for v1 — use: npm run sync:cursor
  console.log(
    'lee is a CLI enrichment service. Use: npm run sync:cursor -- --help',
  );
  await app.close();
}
bootstrap();
