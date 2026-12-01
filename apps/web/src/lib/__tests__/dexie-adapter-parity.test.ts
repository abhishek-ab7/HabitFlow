import { db } from '@/lib/db';
import {
  createDexieDatabaseAdapter,
  runStorageAdapterParityTests,
} from '@habitflow/storage';

runStorageAdapterParityTests('Live HabitFlowDB DexieAdapter', () =>
  createDexieDatabaseAdapter(db)
);
