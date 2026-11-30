import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadEnvironment } from './config/environment';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { WsAdapter } from '@nestjs/platform-ws';

async function bootstrap() {
  const environment = loadEnvironment();
  const app = await NestFactory.create(AppModule);
  app.useWebSocketAdapter(new WsAdapter(app));

  app.setGlobalPrefix('api');
  app.enableCors({
    origin: [environment.frontendOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173'],
  });
  app.useGlobalFilters(new HttpExceptionFilter());

  await app.listen(environment.port);
}

void bootstrap();
