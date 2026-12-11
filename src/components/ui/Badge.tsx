import React from 'react';
import { View, Text, ViewStyle } from 'react-native';
import { radius, spacing, makeStyles, useTheme } from '../../theme';

interface BadgeProps {
  label: string;
  tone?: 'emerald' | 'cyan' | 'amber' | 'violet' | 'rose' | 'slate';
  icon?: React.ReactNode;
  style?: ViewStyle;
}

export function Badge({ label, tone = 'emerald', icon, style }: BadgeProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const getContainerStyle = (): ViewStyle[] => {
    const list: ViewStyle[] = [styles.badge];
    if (tone === 'cyan') list.push(styles.cyan);
    else if (tone === 'amber') list.push(styles.amber);
    else if (tone === 'violet') list.push(styles.violet);
    else if (tone === 'rose') list.push(styles.rose);
    else if (tone === 'slate') list.push(styles.slate);
    else list.push(styles.emerald);

    if (style) list.push(style);
    return list;
  };

  const getTextColor = (): string => {
    if (tone === 'cyan') return colors.cyan;
    if (tone === 'amber') return colors.amber;
    if (tone === 'violet') return colors.violet;
    if (tone === 'rose') return colors.rose;
    if (tone === 'slate') return colors.textSecondary;
    return colors.primaryLight;
  };

  return (
    <View style={getContainerStyle()}>
      {icon && <View style={styles.icon}>{icon}</View>}
      <Text style={[styles.text, { color: getTextColor() }]}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ isDark }) => ({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  icon: {
    marginRight: spacing.xs,
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  emerald: {
    backgroundColor: isDark ? 'rgba(52, 211, 153, 0.16)' : 'rgba(16, 185, 129, 0.12)',
    borderColor: isDark ? 'rgba(52, 211, 153, 0.38)' : 'rgba(16, 185, 129, 0.3)',
  },
  cyan: {
    backgroundColor: isDark ? 'rgba(56, 189, 248, 0.16)' : 'rgba(2, 132, 199, 0.12)',
    borderColor: isDark ? 'rgba(56, 189, 248, 0.38)' : 'rgba(2, 132, 199, 0.3)',
  },
  amber: {
    backgroundColor: isDark ? 'rgba(251, 191, 36, 0.16)' : 'rgba(217, 119, 6, 0.12)',
    borderColor: isDark ? 'rgba(251, 191, 36, 0.38)' : 'rgba(217, 119, 6, 0.3)',
  },
  violet: {
    backgroundColor: isDark ? 'rgba(196, 181, 253, 0.16)' : 'rgba(124, 58, 237, 0.12)',
    borderColor: isDark ? 'rgba(196, 181, 253, 0.38)' : 'rgba(124, 58, 237, 0.3)',
  },
  rose: {
    backgroundColor: isDark ? 'rgba(251, 113, 133, 0.16)' : 'rgba(225, 29, 72, 0.12)',
    borderColor: isDark ? 'rgba(251, 113, 133, 0.38)' : 'rgba(225, 29, 72, 0.3)',
  },
  slate: {
    backgroundColor: isDark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(148, 163, 184, 0.14)',
    borderColor: isDark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(148, 163, 184, 0.3)',
  },
}));
