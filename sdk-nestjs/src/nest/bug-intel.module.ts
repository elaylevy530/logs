import { DynamicModule, FactoryProvider, Module, Provider } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { BugIntelClient } from '../client';
import { BugIntelOptions } from '../types';
import { BUG_INTEL_CLIENT, BUG_INTEL_OPTIONS } from './tokens';
import { BugIntelExceptionFilter } from './exception.filter';
import { BugIntelContextInterceptor } from './context.interceptor';
import { installProcessHooks } from '../node/process-hooks';

export interface BugIntelAsyncOptions {
  imports?: DynamicModule['imports'];
  inject?: FactoryProvider['inject'];
  useFactory: (...args: unknown[]) => Promise<BugIntelOptions> | BugIntelOptions;
}

@Module({})
export class BugIntelModule {
  static forRoot(options: BugIntelOptions): DynamicModule {
    return this.build([{ provide: BUG_INTEL_OPTIONS, useValue: options }]);
  }

  static forRootAsync(asyncOptions: BugIntelAsyncOptions): DynamicModule {
    return this.build(
      [
        {
          provide: BUG_INTEL_OPTIONS,
          useFactory: asyncOptions.useFactory,
          inject: asyncOptions.inject ?? [],
        },
      ],
      asyncOptions.imports,
    );
  }

  private static build(optionProviders: Provider[], imports: DynamicModule['imports'] = []): DynamicModule {
    const clientProvider: Provider = {
      provide: BUG_INTEL_CLIENT,
      useFactory: (opts: BugIntelOptions) => {
        const client = new BugIntelClient(opts);
        installProcessHooks(client);
        return client;
      },
      inject: [BUG_INTEL_OPTIONS],
    };

    return {
      module: BugIntelModule,
      imports,
      providers: [
        ...optionProviders,
        clientProvider,
        BugIntelExceptionFilter,
        BugIntelContextInterceptor,
        { provide: APP_FILTER, useExisting: BugIntelExceptionFilter },
        { provide: APP_INTERCEPTOR, useExisting: BugIntelContextInterceptor },
      ],
      exports: [BUG_INTEL_CLIENT],
    };
  }
}
