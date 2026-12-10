import React, { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/providers/auth';
import { makeStyles, useTheme } from '../src/theme';
import { resolvePostAuthDestination } from '../src/lib/authNav';

export default function Index() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { isLoading, isAuthenticated, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (isAuthenticated && user) {
      resolvePostAuthDestination(user).then((destination) => router.replace(destination));
    } else if (isAuthenticated) {
      // Authenticated but the user object hasn't hydrated yet — fall back to tabs
      // rather than stall; (tabs)/_layout's own check will catch onboarding if needed.
      router.replace('/(tabs)');
    } else {
      router.replace('/(auth)/welcome');
    }
  }, [isLoading, isAuthenticated, user, router]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={colors.primaryLight} />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
}));
