import React, { useCallback, useMemo, useState } from 'react';
import { Dimensions, Image, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, Line, LinearGradient, Stop } from 'react-native-svg';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import type { ProgressPhoto } from '@fitlog/shared';
import { spacing, useTheme } from '../../theme';
import { useStyles } from './ProgressPhotoGallery.styles';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export function BeforeAfterSplitSlider({
  photoA,
  photoB,
}: {
  photoA: ProgressPhoto;
  photoB: ProgressPhoto;
}) {
  const styles = useStyles();
  const [containerWidth, setContainerWidth] = useState(SCREEN_WIDTH - spacing.xl * 2);
  const containerHeight = Math.round(containerWidth * 1.33);
  const sliderPosition = useSharedValue(containerWidth * 0.5);

  const updatePosition = useCallback(
    (x: number) => {
      'worklet';
      const clamped = Math.max(10, Math.min(containerWidth - 10, x));
      sliderPosition.set(clamped);
    },
    [containerWidth, sliderPosition]
  );

  const panGesture = useMemo(() => {
    return Gesture.Pan()
      .onBegin((e) => {
        'worklet';
        updatePosition(e.x);
      })
      .onUpdate((e) => {
        'worklet';
        updatePosition(e.x);
      });
  }, [updatePosition]);

  const clipOverlayStyle = useAnimatedStyle(() => ({
    width: sliderPosition.value,
    height: '100%',
    position: 'absolute',
    left: 0,
    top: 0,
    overflow: 'hidden',
  }));

  const dividerStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    left: sliderPosition.value - 16,
    top: 0,
    bottom: 0,
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
  }));

  return (
    <View
      style={styles.sliderContainer}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 50) {
          setContainerWidth(w);
          sliderPosition.set(w * 0.5);
        }
      }}
    >
      <GestureDetector gesture={panGesture}>
        <View style={[styles.sliderFrame, { height: containerHeight }]}>
          <Image
            source={{ uri: photoB.url || '' }}
            style={[styles.sliderFullImage, { width: containerWidth, height: containerHeight }]}
            resizeMode="cover"
          />

          <Animated.View style={clipOverlayStyle}>
            <Image
              source={{ uri: photoA.url || '' }}
              style={[styles.sliderFullImage, { width: containerWidth, height: containerHeight }]}
              resizeMode="cover"
            />
          </Animated.View>

          <Animated.View style={dividerStyle}>
            <View style={styles.dividerVerticalLine} />
            <View style={styles.dividerPill}>
              <ChevronLeft size={12} color="#FFFFFF" />
              <ChevronRight size={12} color="#FFFFFF" />
            </View>
          </Animated.View>

          <View style={styles.sliderTagLeft}>
            <Text style={styles.sliderTagTitle}>BEFORE</Text>
            <Text style={styles.sliderTagSub}>
              {photoA.date} {photoA.weight_kg ? `· ${photoA.weight_kg}kg` : ''}
            </Text>
          </View>

          <View style={styles.sliderTagRight}>
            <Text style={styles.sliderTagTitle}>AFTER</Text>
            <Text style={styles.sliderTagSub}>
              {photoB.date} {photoB.weight_kg ? `· ${photoB.weight_kg}kg` : ''}
            </Text>
          </View>
        </View>
      </GestureDetector>
      <Text style={styles.sliderHint}>Drag slider left and right to reveal transformation</Text>
    </View>
  );
}

export function BeforeAfterDualView({
  photoA,
  photoB,
}: {
  photoA: ProgressPhoto;
  photoB: ProgressPhoto;
}) {
  const styles = useStyles();

  return (
    <View style={styles.dualViewRow}>
      <View style={styles.dualPanel}>
        <Image source={{ uri: photoA.url || '' }} style={styles.dualImage} resizeMode="cover" />
        <View style={styles.dualBadge}>
          <Text style={styles.dualBadgeTitle}>BEFORE</Text>
          <Text style={styles.dualBadgeSub}>{photoA.date}</Text>
          {photoA.weight_kg ? <Text style={styles.dualBadgeWeight}>{photoA.weight_kg} kg</Text> : null}
        </View>
      </View>

      <View style={styles.dualPanel}>
        <Image source={{ uri: photoB.url || '' }} style={styles.dualImage} resizeMode="cover" />
        <View style={[styles.dualBadge, styles.dualBadgeAfter]}>
          <Text style={styles.dualBadgeTitle}>AFTER</Text>
          <Text style={styles.dualBadgeSub}>{photoB.date}</Text>
          {photoB.weight_kg ? <Text style={styles.dualBadgeWeight}>{photoB.weight_kg} kg</Text> : null}
        </View>
      </View>
    </View>
  );
}

export function ComparisonMetricsBanner({
  photoA,
  photoB,
}: {
  photoA: ProgressPhoto;
  photoB: ProgressPhoto;
}) {
  const styles = useStyles();
  const dA = new Date(photoA.date).getTime();
  const dB = new Date(photoB.date).getTime();
  const daysDiff = Math.abs(Math.round((dB - dA) / (1000 * 60 * 60 * 24)));

  const weightDelta =
    photoA.weight_kg && photoB.weight_kg
      ? Number((photoB.weight_kg - photoA.weight_kg).toFixed(1))
      : null;

  return (
    <View style={styles.metricsBanner}>
      <View style={styles.metricItem}>
        <Text style={styles.metricLabel}>TIMEFRAME</Text>
        <Text style={styles.metricValue}>
          {daysDiff} {daysDiff === 1 ? 'day' : 'days'} apart
        </Text>
      </View>

      <View style={styles.metricDivider} />

      <View style={styles.metricItem}>
        <Text style={styles.metricLabel}>NET WEIGHT CHANGE</Text>
        <Text
          style={[
            styles.metricValue,
            weightDelta != null && weightDelta < 0
              ? styles.textGreen
              : weightDelta != null && weightDelta > 0
                ? styles.textAmber
                : null,
          ]}
        >
          {weightDelta != null ? `${weightDelta > 0 ? '+' : ''}${weightDelta} kg` : 'Unrecorded'}
        </Text>
      </View>
    </View>
  );
}

export function PostureSilhouetteGuide({ angle }: { angle: string }) {
  const { colors } = useTheme();
  const guideColor = colors.heroCyan;
  const isSide = angle === 'SIDE_LEFT' || angle === 'SIDE_RIGHT';

  return (
    <Svg width="100%" height="100%" viewBox="0 0 300 400">
      <Defs>
        <LinearGradient id="guideGlow" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={guideColor} stopOpacity="0.85" />
          <Stop offset="1" stopColor={guideColor} stopOpacity="0.25" />
        </LinearGradient>
      </Defs>

      <Line
        x1="150"
        y1="20"
        x2="150"
        y2="380"
        stroke={guideColor}
        strokeWidth="1.2"
        strokeDasharray="4 4"
        opacity="0.65"
      />
      <Ellipse
        cx="150"
        cy="65"
        rx={isSide ? 28 : 24}
        ry="32"
        fill="none"
        stroke={guideColor}
        strokeWidth="1.8"
        strokeDasharray="6 3"
        opacity="0.8"
      />
      <Line x1="135" y1="60" x2="165" y2="60" stroke={guideColor} strokeWidth="1.5" opacity="0.75" />
      <Line x1="142" y1="90" x2="158" y2="90" stroke={guideColor} strokeWidth="1.5" opacity="0.75" />
      <Line
        x1={isSide ? 120 : 80}
        y1="115"
        x2={isSide ? 180 : 220}
        y2="115"
        stroke={guideColor}
        strokeWidth="2"
        opacity="0.85"
      />
      <Line
        x1={isSide ? 125 : 100}
        y1="155"
        x2={isSide ? 175 : 200}
        y2="155"
        stroke={guideColor}
        strokeWidth="1.2"
        strokeDasharray="3 3"
        opacity="0.6"
      />
      <Line
        x1={isSide ? 130 : 105}
        y1="205"
        x2={isSide ? 170 : 195}
        y2="205"
        stroke={guideColor}
        strokeWidth="1.6"
        strokeDasharray="5 3"
        opacity="0.8"
      />
      <Line
        x1={isSide ? 125 : 95}
        y1="245"
        x2={isSide ? 175 : 205}
        y2="245"
        stroke={guideColor}
        strokeWidth="1.6"
        opacity="0.7"
      />
      <Line
        x1={isSide ? 135 : 110}
        y1="315"
        x2={isSide ? 165 : 190}
        y2="315"
        stroke={guideColor}
        strokeWidth="1.2"
        strokeDasharray="4 4"
        opacity="0.6"
      />

      {!isSide ? (
        <>
          <Circle cx="120" cy="375" r="7" stroke={guideColor} strokeWidth="1.8" fill="none" opacity="0.8" />
          <Circle cx="180" cy="375" r="7" stroke={guideColor} strokeWidth="1.8" fill="none" opacity="0.8" />
        </>
      ) : (
        <Circle cx="150" cy="375" r="9" stroke={guideColor} strokeWidth="1.8" fill="none" opacity="0.8" />
      )}
    </Svg>
  );
}
