import React from 'react';
import { FlatList, Pressable, Text, StyleSheet } from 'react-native';
import { FormModal } from './FormModal';
import { colors } from '../../theme/tokens';

const itemHeight = 54;
const itemGap = 6;
const itemStride = itemHeight + itemGap;

export interface SelectModalProps<T> {
  visible: boolean;
  title: string;
  items: readonly T[];
  selectedKey?: string;
  initialScrollIndex?: number;
  getKey: (item: T) => string;
  getLabel: (item: T) => string;
  onSelect: (item: T) => void | false;
  onClose: () => void;
  emptyText?: string;
  footer?: React.ReactNode;
  error?: string;
  create?: { label: string; onPress: () => void };
}

export function SelectModal<T>({ visible, title, items, selectedKey, initialScrollIndex, getKey, getLabel,
  onSelect, onClose, create, footer, error, emptyText = 'Нет доступных вариантов' }: SelectModalProps<T>) {
  if (!visible) return null;
  return (
    <FormModal list title={title} onClose={onClose} error={error}>
      <FlatList
        data={items}
        initialScrollIndex={initialScrollIndex}
        getItemLayout={initialScrollIndex == null ? undefined : (_, index) => ({
          length: itemStride, offset: itemStride * index, index,
        })}
        extraData={selectedKey}
        keyExtractor={getKey}
        keyboardShouldPersistTaps="handled"
        ListFooterComponent={<>{create && (
          <Pressable style={styles.item} onPress={() => { onClose(); create.onPress(); }}>
            <Text style={styles.label}>{create.label}</Text>
          </Pressable>
        )}{footer}</>}
        ListEmptyComponent={<Text style={styles.label}>{emptyText}</Text>}
        renderItem={({ item }) => {
          const selected = getKey(item) === selectedKey;
          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              style={[styles.item, initialScrollIndex != null && styles.fixedItem, selected && styles.selected]}
              onPress={() => { if (onSelect(item) !== false) onClose(); }}
            >
              <Text style={styles.label}>{getLabel(item)}</Text>
            </Pressable>
          );
        }}
      />
    </FormModal>
  );
}

const styles = StyleSheet.create({
  item: { backgroundColor: '#E5F0ED', borderRadius: 16, minHeight: itemHeight, padding: 12,
    justifyContent: 'center', marginBottom: itemGap, borderWidth: 1, borderColor: 'transparent' },
  fixedItem: { height: itemHeight, paddingVertical: 0 },
  selected: { borderColor: colors.primary },
  label: { color: colors.primary, fontSize: 16, fontWeight: '500' },
});
