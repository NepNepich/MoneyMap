import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView, Platform } from 'react-native';
import { displayTime, validTime, type TimeValue } from '../../utils/schedule';

export interface TimePickerModalProps {
  visible: boolean;
  value?: TimeValue;
  onClose: () => void;
  onSave: (time: TimeValue) => void;
}

const row = 40;
const numbers = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

const WheelItem = React.memo(function WheelItem({ index, selected, onSelect }: {
  index: number;
  selected: boolean;
  onSelect: (index: number) => void;
}) {
  return (
    <Pressable style={styles.pickerItem} onPress={() => onSelect(index)}
      accessibilityState={{ selected }}>
      <Text style={[styles.pickerText, selected && styles.selectedText]}>{numbers[index]}</Text>
    </Pressable>
  );
});

function Wheel({ label, count, value, onChange }: {
  label: string;
  count: number;
  value: number;
  onChange: (value: number) => void;
}) {
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const positioned = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const align = useCallback((index: number) => {
    ref.current?.scrollTo({ y: index * row, animated: false });
  }, []);
  const select = useCallback((index: number) => {
    clearTimeout(timer.current);
    align(index);
    onChange(index);
  }, [align, onChange]);

  return (
    <View style={styles.pickerColumn}>
      <Text style={styles.pickerHeader}>{label}</Text>
      <View style={styles.scrollArea}>
        <View pointerEvents="none" style={styles.selectedItem} />
        <ScrollView
          ref={ref}
          accessibilityLabel={label}
          showsVerticalScrollIndicator={false}
          snapToInterval={row}
          decelerationRate="fast"
          bounces={false}
          overScrollMode="never"
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingVertical: row * 2 }}
          onContentSizeChange={() => {
            if (positioned.current) return;
            positioned.current = true;
            align(value);
          }}
          onScroll={({ nativeEvent }) => {
            const offset = nativeEvent.contentOffset.y;
            const index = Math.max(0, Math.min(count - 1, Math.round(offset / row)));
            if (value !== index) onChange(index);
            if (Platform.OS === 'web') {
              clearTimeout(timer.current);
              if (offset !== index * row) timer.current = setTimeout(() => align(index), 120);
            }
          }}
        >
          {numbers.slice(0, count).map((text, index) => (
            <WheelItem key={text} index={index} selected={value === index} onSelect={select} />
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

export const TimePickerModal = (props: TimePickerModalProps) =>
  props.visible ? <TimePicker {...props} /> : null;

function TimePicker({ value, onSave, onClose }: TimePickerModalProps) {
  const now = new Date();
  const valid = value && validTime(value);
  const [hours, setHours] = useState(valid ? value.hours : now.getHours());
  const [minutes, setMinutes] = useState(valid ? value.minutes : now.getMinutes());
  const handleSave = () => {
    onSave({ hours, minutes });
    onClose();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.container}>
          <Text style={styles.title}>Выберите время</Text>
          <Text style={styles.preview}>{displayTime({ hours, minutes })}</Text>
          <View style={styles.pickersRow}>
            <Wheel label="Часы" count={24} value={hours} onChange={setHours} />
            <Text style={styles.colon}>:</Text>
            <Wheel label="Минуты" count={60} value={minutes} onChange={setMinutes} />
          </View>
          <View style={styles.actions}>
            <Pressable style={styles.cancelButton} onPress={onClose}>
              <Text style={styles.cancelButtonText}>Отмена</Text>
            </Pressable>
            <Pressable style={styles.saveButton} onPress={handleSave}>
              <Text style={styles.saveButtonText}>Сохранить</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.4)', justifyContent: 'center', alignItems: 'center' },
  container: { width: 320, maxWidth: '96%', backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#D9D9D9' },
  title: { fontSize: 16, fontWeight: '600', color: '#000000', textAlign: 'center', marginBottom: 16 },
  
  pickersRow: { flexDirection: 'row', justifyContent: 'center', gap: 20 },
  pickerColumn: { alignItems: 'center', flex: 1 },
  pickerHeader: { fontSize: 16, fontWeight: '600', color: '#116F63', marginBottom: 8 },
  preview: { fontSize: 20, fontWeight: '600', textAlign: 'center', color: '#116F63', marginBottom: 10 },
  colon: { fontSize: 20, color: '#116F63', marginTop: 114 },
  scrollArea: { height: row * 5, width: 60 },
  pickerItem: { height: row, justifyContent: 'center', alignItems: 'center', width: 60 },
  selectedItem: { position: 'absolute', top: row * 2, height: row, width: '100%', backgroundColor: '#E5F0ED', borderRadius: 8 },
  pickerText: { fontSize: 20, fontWeight: '500', color: '#000000' },
  selectedText: { fontWeight: '600', color: '#116F63' },

  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, gap: 10 },
  cancelButton: { flex: 1, height: 39, backgroundColor: '#E5F0ED', borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  cancelButtonText: { fontSize: 13, fontWeight: '500', color: '#116F63' },
  saveButton: { flex: 1, height: 39, backgroundColor: '#116F63', borderRadius: 8, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#2D871F' },
  saveButtonText: { fontSize: 13, fontWeight: '500', color: '#FFFFFF' },
});
