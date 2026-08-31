import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  console.log(
    'Lee is an AI-assistant enrichment CLI. Use: npm run sync:cursor -- --help',
  );
  await app.close();
}
bootstrap();
