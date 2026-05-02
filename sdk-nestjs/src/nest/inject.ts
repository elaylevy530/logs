import { Inject } from '@nestjs/common';
import { BUG_INTEL_CLIENT } from './tokens';

export const InjectBugIntel = (): ReturnType<typeof Inject> => Inject(BUG_INTEL_CLIENT);
