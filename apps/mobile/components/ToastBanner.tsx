import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react-native';
import { useToastStore, type ToastMessage } from '../adapters/android-notifier';
import { useAppTheme } from '../theme/ThemeProvider';

function resolveToastAccent(
  type: ToastMessage['type'],
  tokens: ReturnType<typeof useAppTheme>['tokens']
): string {
  switch (type) {
    case 'success':
      return tokens.success;
    case 'error':
      return tokens.destructive;
    case 'warning':
      return tokens.warning;
    case 'info':
    default:
      return tokens.info;
  }
}

function ToastIcon({ type, color }: { type: ToastMessage['type']; color: string }) {
  switch (type) {
    case 'success':
      return <CheckCircle2 size={18} color={color} />;
    case 'error':
      return <AlertCircle size={18} color={color} />;
    case 'warning':
      return <AlertTriangle size={18} color={color} />;
    case 'info':
    default:
      return <Info size={18} color={color} />;
  }
}

export function ToastBanner(): React.JSX.Element | null {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);
  const { tokens, material } = useAppTheme();
  const insets = useSafeAreaInsets();

  if (toasts.length === 0) return null;

  const chromeSpec = material.surfaces.chrome;

  return (
    <View pointerEvents="box-none" style={[styles.container, { top: insets.top + 8 }]}>
      {toasts.slice(0, 3).map((toast) => {
        const accentColor = resolveToastAccent(toast.type, tokens);
        return (
          <Pressable
            key={toast.id}
            onPress={() => dismiss(toast.id)}
            accessibilityRole="alert"
            style={[
              styles.card,
              {
                borderRadius: material.radii.card,
                backgroundColor: chromeSpec.backgroundColor,
                borderColor: chromeSpec.borderColor,
                borderLeftColor: accentColor,
                elevation: chromeSpec.elevation,
              },
            ]}
          >
            {material.specular.enabled ? (
              <View
                pointerEvents="none"
                style={[styles.specularRim, { backgroundColor: material.specular.chromeRimColor }]}
              />
            ) : null}
            <ToastIcon type={toast.type} color={accentColor} />
            <View style={styles.textWrap}>
              <Text style={[styles.message, { color: tokens.foreground }]} numberOfLines={2}>
                {toast.message}
              </Text>
              {toast.description ? (
                <Text style={[styles.description, { color: tokens.mutedForeground }]} numberOfLines={2}>
                  {toast.description}
                </Text>
              ) : null}
            </View>
            <Pressable
              onPress={() => dismiss(toast.id)}
              hitSlop={8}
              accessibilityLabel="Dismiss notification"
            >
              <X size={16} color={tokens.mutedForeground} />
            </Pressable>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 1000,
    gap: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderLeftWidth: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  specularRim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  message: {
    fontSize: 13,
    fontWeight: '600',
  },
  description: {
    fontSize: 12,
  },
});
