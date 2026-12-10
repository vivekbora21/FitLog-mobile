import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle } from 'react-native-svg';
import { makeStyles, useTheme } from '../../theme';
import { getInitials } from '../../lib/format';

interface AvatarProps {
  name?: string | null;
  imageUrl?: string | null;
  size?: number;
  ring?: boolean;
  progressPct?: number;
}

export function Avatar({ name, imageUrl, size = 44, ring = false, progressPct }: AvatarProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const hasHalo = typeof progressPct === 'number';
  const inner = hasHalo || ring ? size - 6 : size;
  const radius = (size - 3) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedPct = hasHalo ? Math.min(100, Math.max(0, progressPct!)) : 0;
  const strokeDashoffset = circumference * (1 - clampedPct / 100);

  return (
    <View
      style={[
        styles.outer,
        { width: size, height: size, borderRadius: size / 2 },
        ring && !hasHalo && styles.ring,
      ]}
    >
      {hasHalo && (
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={colors.borderSubtle}
            strokeWidth={2.5}
            fill="none"
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={colors.primaryLight}
            strokeWidth={2.5}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
      )}
      {imageUrl ? (
        <Image
          source={{ uri: imageUrl }}
          style={{ width: inner, height: inner, borderRadius: inner / 2 }}
          contentFit="cover"
          transition={200}
        />
      ) : (
        <View style={[styles.initialsBox, { width: inner, height: inner, borderRadius: inner / 2 }]}>
          <Text style={[styles.initials, { fontSize: inner * 0.38 }]}>{getInitials(name)}</Text>
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  outer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    borderWidth: 2,
    borderColor: colors.primaryLight,
  },
  initialsBox: {
    backgroundColor: colors.primarySurface,
    borderWidth: 1,
    borderColor: colors.borderGlow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    color: colors.primaryLight,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
}));
