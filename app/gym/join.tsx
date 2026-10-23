import React, { useEffect, useState } from 'react';
import { View, Text, FlatList } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Search, Building2, Users } from 'lucide-react-native';
import { api, extractErrorMessage } from '../../src/api/client';
import { Badge, Button, EmptyState, ErrorState, Input, LoadingSpinner, SheetScreen, useToast } from '../../src/components/ui';
import { radius, spacing, makeStyles, useTheme } from '../../src/theme';
import { haptics } from '../../src/lib/haptics';
import { useAuth } from '../../src/providers/auth';
import type { GymDirectoryEntry } from '../../src/types';

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export default function JoinGymScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const toast = useToast();
  const { refreshUser } = useAuth();
  const [search, setSearch] = useState('');
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const debouncedSearch = useDebounced(search.trim(), 300);

  const directoryQuery = useQuery({
    queryKey: ['gymDirectory', debouncedSearch],
    queryFn: () => api.getGymDirectory(debouncedSearch || undefined),
  });

  const handleJoin = async (gym: GymDirectoryEntry) => {
    if (joiningId) return;
    setJoiningId(gym.id);
    try {
      await api.joinGym(gym.id);
      haptics.success();
      toast({ message: `You joined ${gym.name}` });
      await refreshUser();
      router.back();
    } catch (err) {
      haptics.error();
      toast({ message: extractErrorMessage(err) });
    } finally {
      setJoiningId(null);
    }
  };

  const gyms = directoryQuery.data ?? [];

  return (
    <SheetScreen title="Join a gym" subtitle="Browse gyms and join one as a member">
      <Input
        placeholder="Search by name or city"
        value={search}
        onChangeText={setSearch}
        leftIcon={<Search size={18} color={colors.textMuted} />}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />

      {directoryQuery.isLoading ? (
        <LoadingSpinner message="Loading gyms…" />
      ) : directoryQuery.isError ? (
        <ErrorState
          message={extractErrorMessage(directoryQuery.error)}
          onRetry={() => directoryQuery.refetch()}
          retrying={directoryQuery.isFetching}
        />
      ) : gyms.length === 0 ? (
        <EmptyState
          icon={<Building2 size={28} color={colors.textMuted} />}
          title="No gyms found"
          description={debouncedSearch ? 'Try a different search term.' : 'There are no gyms to join yet.'}
        />
      ) : (
        <FlatList
          data={gyms}
          keyExtractor={(g) => g.id}
          scrollEnabled={false}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item }) => (
            <View style={styles.gymCard}>
              <View style={styles.gymIcon}>
                <Building2 size={20} color={colors.primaryLight} />
              </View>
              <View style={styles.gymInfo}>
                <Text style={styles.gymName} numberOfLines={1}>
                  {item.name}
                </Text>
                {item.city ? (
                  <Text style={styles.gymMeta} numberOfLines={1}>
                    {item.city}
                    {item.state ? `, ${item.state}` : ''}
                  </Text>
                ) : null}
                <View style={styles.gymBadges}>
                  {item.business_type ? <Badge label={item.business_type} tone="cyan" /> : null}
                  <Badge
                    label={`${item.members_count} member${item.members_count === 1 ? '' : 's'}`}
                    tone="slate"
                    icon={<Users size={10} color={colors.textSecondary} />}
                  />
                </View>
              </View>
              <Button
                title="Join"
                size="sm"
                loading={joiningId === item.id}
                disabled={joiningId !== null && joiningId !== item.id}
                onPress={() => handleJoin(item)}
              />
            </View>
          )}
        />
      )}
    </SheetScreen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  separator: {
    height: spacing.sm,
  },
  gymCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  gymIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gymInfo: {
    flex: 1,
    gap: 4,
  },
  gymName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  gymMeta: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  gymBadges: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: 2,
    flexWrap: 'wrap',
  },
}));
