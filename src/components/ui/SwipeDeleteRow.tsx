import React from 'react';
import { Text, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Trash2 } from 'lucide-react-native';
import { haptics } from '../../lib/haptics';
import { makeStyles, radius } from '../../theme';

interface SwipeDeleteRowProps {
  disabled?: boolean;
  onDelete: () => void;
  borderRadius?: number;
  children: React.ReactNode;
}

export function SwipeDeleteRow({
  disabled = false,
  onDelete,
  borderRadius = radius.lg,
  children,
}: SwipeDeleteRowProps) {
  const styles = useStyles();

  return (
    <ReanimatedSwipeable
      friction={2}
      rightThreshold={48}
      overshootRight={false}
      enabled={!disabled}
      onSwipeableOpen={(direction) => {
        if (direction === 'left') {
          haptics.medium();
          onDelete();
        }
      }}
      renderRightActions={() => (
        <View style={[styles.swipeDelete, { borderRadius }]}>
          <Trash2 size={18} color="#FFFFFF" />
          <Text style={styles.swipeDeleteText}>Delete</Text>
        </View>
      )}
    >
      {children}
    </ReanimatedSwipeable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  swipeDelete: {
    width: 96,
    backgroundColor: colors.error,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 4,
    gap: 2,
  },
  swipeDeleteText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
}));
