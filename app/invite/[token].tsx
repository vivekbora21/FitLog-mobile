import React, { useEffect, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckCircle2, XCircle } from 'lucide-react-native';
import { api, extractErrorMessage } from '../../src/api/client';
import { Button, LoadingSpinner, SheetScreen } from '../../src/components/ui';
import { radius, spacing, makeStyles, useTheme } from '../../src/theme';
import { haptics } from '../../src/lib/haptics';
import { useAuth } from '../../src/providers/auth';
import { humanize } from '../../src/lib/format';
import { setPendingInviteToken } from '../../src/lib/pendingInvite';
import type { GymMembership } from '../../src/types';

type State = { status: 'loading' } | { status: 'success'; membership: GymMembership } | { status: 'error'; message: string };

export default function AcceptInvitationScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { token } = useLocalSearchParams<{ token: string }>();
  const { isAuthenticated, isLoading: authLoading, refreshUser } = useAuth();
  const [state, setState] = useState<State>({ status: 'loading' });
  const fired = useRef(false);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      // Stash the invite token so login/signup can send the user back here once
      // they've authenticated, instead of silently losing the invite.
      if (token) setPendingInviteToken(token);
      router.replace('/(auth)/login');
      return;
    }
    if (fired.current || !token) return;
    fired.current = true;

    (async () => {
      try {
        const membership = await api.acceptInvitation(token);
        await refreshUser();
        haptics.success();
        setState({ status: 'success', membership });
      } catch (err) {
        haptics.error();
        setState({ status: 'error', message: extractErrorMessage(err) });
      }
    })();
  }, [authLoading, isAuthenticated, token, router, refreshUser]);

  const continueToApp = () => router.replace('/(tabs)/profile');

  return (
    <SheetScreen title="Gym invitation">
      {state.status === 'loading' ? (
        <LoadingSpinner fullScreen message="Accepting invitation…" />
      ) : state.status === 'success' ? (
        <View style={styles.center}>
          <View style={[styles.iconCircle, { backgroundColor: colors.primarySurface }]}>
            <CheckCircle2 size={32} color={colors.primaryLight} />
          </View>
          <Text style={styles.title}>You're in!</Text>
          <Text style={styles.message}>
            You joined {state.membership.gym_name || 'the gym'} as {humanize(state.membership.role)}.
          </Text>
          <Button title="Continue" size="lg" onPress={continueToApp} style={styles.button} />
        </View>
      ) : (
        <View style={styles.center}>
          <View style={[styles.iconCircle, { backgroundColor: colors.errorBackground }]}>
            <XCircle size={32} color={colors.error} />
          </View>
          <Text style={styles.title}>Couldn't accept invitation</Text>
          <Text style={styles.message}>{state.message}</Text>
          <Button title="Go back" variant="secondary" size="lg" onPress={() => router.back()} style={styles.button} />
        </View>
      )}
    </SheetScreen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  center: {
    alignItems: 'center',
    paddingTop: spacing.xxl,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
    lineHeight: 20,
    maxWidth: 320,
  },
  button: {
    marginTop: spacing.xl,
    minWidth: 200,
  },
}));
