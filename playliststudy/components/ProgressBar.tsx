import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../lib/theme';

interface ProgressBarProps {
  ratio: number;
  height?: number;
  color?: string;
}

export function ProgressBar({ ratio, height = 6, color }: ProgressBarProps) {
  const { colors } = useTheme();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));

  return (
    <View
      style={[
        styles.track,
        {
          height,
          borderRadius: height / 2,
          backgroundColor: colors.surfaceElevated,
        },
      ]}
    >
      <View
        style={[
          styles.fill,
          {
            width: `${Math.round(clamped * 100)}%`,
            height,
            borderRadius: height / 2,
            backgroundColor: color ?? colors.accent,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
  },
  fill: {},
});
