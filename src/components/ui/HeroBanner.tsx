import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { makeStyles, spacing } from '../../theme';

interface HeroBannerProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  waveOpacity?: number;
}

export function HeroBanner({
  children,
  style,
  contentStyle,
  waveOpacity = 0.65,
}: HeroBannerProps) {
  const styles = useStyles();

  return (
    <View style={[styles.card, style]}>
      <Image
        source={require('../../../assets/mobile-card-wave.jpg')}
        style={[styles.waveBg, { opacity: waveOpacity }]}
        contentFit="cover"
      />
      <View style={styles.scrim} />
      <View style={[styles.inner, contentStyle]}>{children}</View>
    </View>
  );
}

const useStyles = makeStyles(({ colors, isDark }) => ({
  card: {
    position: 'relative',
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: colors.heroSurface,
    borderWidth: 1,
    borderColor: colors.heroBorder,
    shadowColor: isDark ? '#000000' : colors.heroShadow,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: isDark ? 0.36 : 0.22,
    shadowRadius: 20,
    elevation: 5,
  },
  waveBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.heroScrim,
  },
  inner: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
}));
