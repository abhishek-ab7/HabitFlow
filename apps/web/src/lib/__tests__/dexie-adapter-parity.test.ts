import { db } from '@/lib/db';
import { createDexieDatabaseAdapter } from '@habitflow/storage';
import { runStorageAdapterParityTests } from '@habitflow/storage/testing';

runStorageAdapterParityTests('Live HabitFlowDB DexieAdapter', () =>
  createDexieDatabaseAdapter(db)
);
