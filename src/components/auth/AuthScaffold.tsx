import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { FadeInDown, FadeInUp, type AnimatedStyle } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft, Dumbbell } from 'lucide-react-native';
import { Card } from '../ui/Card';
import { haptics } from '../../lib/haptics';
import { makeStyles, radius, spacing, useTheme } from '../../theme';

interface AuthScaffoldProps {
  tagline?: string;
  badgeText?: string;
  backLabel?: string;
  alwaysShowBack?: boolean;
  headerIcon?: React.ReactNode;
  shakeStyle?: AnimatedStyle<{ transform: { translateX: number }[] }>;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthScaffold({
  tagline = 'Precision Athletic & Hypertrophy Tracking',
  badgeText = 'ATHLETIC PERFORMANCE SYSTEM',
  backLabel = 'Back',
  alwaysShowBack = false,
  headerIcon,
  shakeStyle,
  children,
  footer,
}: AuthScaffoldProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContainer}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.ambientAura} />

          <View style={styles.contentWrapper}>
            {(alwaysShowBack || router.canGoBack()) && (
              <TouchableOpacity
                style={styles.backBtn}
                onPress={() => {
                  haptics.selection();
                  router.back();
                }}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Go back"
              >
                <ArrowLeft size={16} color={colors.textSecondary} />
                <Text style={styles.backBtnText}>{backLabel}</Text>
              </TouchableOpacity>
            )}

            <Animated.View entering={FadeInUp.duration(500)} style={styles.brandContainer}>
              <View style={styles.badgePill}>
                <View style={styles.badgeDot} />
                <Text style={styles.badgeText}>{badgeText}</Text>
              </View>

              <View style={styles.logoIcon}>
                {headerIcon ?? <Dumbbell size={28} color={colors.primaryLight} strokeWidth={2.4} />}
              </View>

              <View style={styles.logoTextRow}>
                <Text style={styles.brandTitle}>FIT</Text>
                <Text style={styles.brandTitleAccent}>LOG</Text>
              </View>
              <Text style={styles.brandTagline}>{tagline}</Text>
            </Animated.View>

            <Animated.View entering={FadeInDown.delay(100).duration(500)}>
              <Animated.View style={shakeStyle}>
                <Card elevated style={styles.card}>
                  {children}
                </Card>
              </Animated.View>
            </Animated.View>

            {footer}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles(({ colors, shadows, isDark }) => ({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxxl,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ambientAura: {
    position: 'absolute',
    top: -100,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: colors.primaryLight,
    opacity: isDark ? 0.08 : 0.05,
    alignSelf: 'center',
  },
  contentWrapper: {
    width: '100%',
    maxWidth: 420,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginBottom: spacing.md,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  brandContainer: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    marginBottom: spacing.md,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primaryLight,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.6,
  },
  logoIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.borderBright,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
    shadowColor: colors.primaryLight,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: isDark ? 0.25 : 0.12,
    shadowRadius: 10,
    elevation: 3,
  },
  logoTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandTitle: {
    fontSize: 27,
    fontWeight: '900',
    color: colors.textPrimary,
    letterSpacing: 1.2,
  },
  brandTitleAccent: {
    fontSize: 27,
    fontWeight: '900',
    color: colors.primaryLight,
    letterSpacing: 1.2,
  },
  brandTagline: {
    fontSize: 12.5,
    color: colors.textSecondary,
    marginTop: spacing.xs - 2,
    letterSpacing: 0.2,
    fontWeight: '500',
  },
  card: {
    padding: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
}));
