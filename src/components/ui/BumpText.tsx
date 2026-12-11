import React, { useEffect } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

export function BumpText({ value, style }: { value: string | number; style?: StyleProp<TextStyle> }) {
  const scale = useSharedValue(1);

  useEffect(() => {
    scale.value = withSequence(
      withTiming(1.28, { duration: 80 }),
      withSpring(1, { damping: 10, stiffness: 220 }),
    );
  }, [value, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animStyle}>
      <Text style={style}>{value}</Text>
    </Animated.View>
  );
}
