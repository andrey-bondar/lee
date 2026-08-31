import { Global, Module } from '@nestjs/common';
import { LeeConfigService } from './lee-config.service';

@Global()
@Module({
  providers: [LeeConfigService],
  exports: [LeeConfigService],
})
export class ConfigModule {}
