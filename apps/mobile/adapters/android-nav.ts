import { router } from 'expo-router';
import type { NavAdapter } from '@habitflow/core';

export function createAndroidNav(): NavAdapter {
  return {
    push(path: string): void {
      router.push(path as never);
    },

    replace(path: string): void {
      router.replace(path as never);
    },

    back(): void {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/' as never);
      }
    },
  };
}
