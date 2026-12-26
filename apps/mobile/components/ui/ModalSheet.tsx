import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';

export interface ModalSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  header?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scrollable?: boolean;
  showCloseButton?: boolean;
  dismissOnBackdrop?: boolean;
  maxHeightPercent?: `${number}%`;
  contentStyle?: StyleProp<ViewStyle>;
}

export function ModalSheet({
  visible,
  onClose,
  title,
  subtitle,
  header,
  children,
  footer,
  scrollable = true,
  showCloseButton = true,
  dismissOnBackdrop = true,
  maxHeightPercent = '88%',
  contentStyle,
}: ModalSheetProps): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { tokens, material, isDark } = useAppTheme();

  const body = scrollable ? (
    <ScrollView
      contentContainerStyle={[styles.scrollBody, contentStyle]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.staticBody, contentStyle]}>{children}</View>
  );

  const chromeSpec = material.surfaces.chrome;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView style={styles.flex} behavior="height">
        <Pressable
          style={[
            styles.backdrop,
            { backgroundColor: isDark ? 'rgba(0,0,0,0.65)' : 'rgba(10,16,27,0.42)' },
          ]}
          onPress={dismissOnBackdrop ? onClose : undefined}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.sheet,
              {
                maxHeight: maxHeightPercent,
                borderTopLeftRadius: material.radii.sheet,
                borderTopRightRadius: material.radii.sheet,
                backgroundColor: chromeSpec.backgroundColor,
                borderColor: chromeSpec.borderColor,
                elevation: chromeSpec.elevation,
                paddingBottom: Math.max(insets.bottom, SPACING.lg),
              },
            ]}
          >
            {material.specular.enabled ? (
              <View
                pointerEvents="none"
                style={[styles.specularRim, { backgroundColor: material.specular.chromeRimColor }]}
              />
            ) : null}

            <View style={styles.handleWrap}>
              <View style={[styles.handle, { backgroundColor: tokens.border }]} />
            </View>

            {header ? (
              <View style={[styles.customHeader, { borderBottomColor: tokens.border }]}>
                {header}
              </View>
            ) : title || subtitle || showCloseButton ? (
              <View style={[styles.header, { borderBottomColor: tokens.border }]}>
                <View style={styles.headerText}>
                  {title ? (
                    <Text
                      style={[styles.title, { color: tokens.foreground }]}
                      numberOfLines={1}
                    >
                      {title}
                    </Text>
                  ) : null}
                  {subtitle ? (
                    <Text
                      style={[styles.subtitle, { color: tokens.mutedForeground }]}
                      numberOfLines={2}
                    >
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
                {showCloseButton ? (
                  <Pressable
                    onPress={onClose}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Close sheet"
                    android_ripple={{ color: tokens.accent, borderless: true }}
                    style={[styles.closeBtn, { backgroundColor: tokens.muted }]}
                  >
                    <X size={18} color={tokens.mutedForeground} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {body}

            {footer ? (
              <View style={[styles.footer, { borderTopColor: tokens.border }]}>
                {footer}
              </View>
            ) : null}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  specularRim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    zIndex: 2,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: RADII.full,
  },
  customHeader: {
    paddingHorizontal: SPACING.md + 2,
    paddingBottom: SPACING.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg + 2,
    paddingBottom: SPACING.md + 2,
    borderBottomWidth: 1,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  staticBody: {
    padding: SPACING.lg,
  },
  footer: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
  },
});
