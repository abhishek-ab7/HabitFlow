import { AppState, Share } from 'react-native';
import type {
  NetworkLifecycleAdapter,
  PickedBase64Image,
  PlatformCapabilitiesAdapter,
} from '@habitflow/core';

export function createAndroidCapabilities(
  lifecycle?: NetworkLifecycleAdapter
): PlatformCapabilitiesAdapter {
  return {
    async shareText(payload: { title?: string; text: string; url?: string }): Promise<boolean> {
      try {
        const message = payload.url ? `${payload.text}\n${payload.url}` : payload.text;
        const result = await Share.share({
          title: payload.title,
          message,
        });
        return result.action !== Share.dismissedAction;
      } catch {
        return false;
      }
    },

    async readClipboard(): Promise<string | null> {
      return null;
    },

    async writeClipboard(): Promise<boolean> {
      return false;
    },

    async pickImagesAsBase64(): Promise<PickedBase64Image[]> {
      return [];
    },

    async exportJsonFile(fileName: string, jsonContent: string): Promise<void> {
      await Share.share({
        title: fileName,
        message: jsonContent,
      });
    },

    isOnline(): boolean {
      return lifecycle ? lifecycle.isOnline() : true;
    },

    onForegroundResume(callback: () => void): () => void {
      if (lifecycle) {
        return lifecycle.onForeground(callback);
      }

      let previousState = AppState.currentState;
      const sub = AppState.addEventListener('change', (nextState) => {
        if (previousState !== 'active' && nextState === 'active') {
          callback();
        }
        previousState = nextState;
      });
      return () => sub.remove();
    },
  };
}
