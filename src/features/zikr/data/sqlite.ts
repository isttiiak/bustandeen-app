import { openSqlRunner } from '@/db/runner';

import type { SqlRunner } from './repo';

/** Opens the encrypted database (once) and returns a runner over its synchronous API. */
export const openZikrDatabase = (): Promise<SqlRunner> => openSqlRunner();
