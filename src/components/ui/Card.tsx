import React from 'react';
import { View, ViewStyle, ViewProps, StyleProp } from 'react-native';
import { PressableScale } from './PressableScale';
import { radius, spacing, makeStyles } from '../../theme';

interface CardProps extends ViewProps {
  elevated?: boolean;
  highlighted?: boolean;
  /** Makes the whole card tappable with spring + haptic feedback. */
  onPress?: () => void;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export function Card({
  elevated = false,
  highlighted = false,
  onPress,
  accessibilityHint,
  style,
  children,
  ...rest
}: CardProps) {
  const styles = useStyles();
  const cardStyle = [
    styles.card,
    elevated && styles.cardElevated,
    highlighted && styles.cardHighlighted,
    style,
  ];

  if (onPress) {
    return (
      <PressableScale
        onPress={onPress}
        scaleTo={0.98}
        accessibilityHint={accessibilityHint}
        style={cardStyle}
        {...rest}
      >
        {children}
      </PressableScale>
    );
  }

  return (
    <View style={cardStyle} {...rest}>
      {children}
    </View>
  );
}

const useStyles = makeStyles(({ colors, shadows }) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginVertical: spacing.xs,
    ...shadows.elevated,
  },
  cardElevated: {
    backgroundColor: colors.surfaceCardElevated,
    borderColor: colors.borderSubtle,
    ...shadows.card,
  },
  cardHighlighted: {
    borderColor: colors.borderGlow,
    backgroundColor: colors.surfaceHighlighted,
  },
}));
