import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, KeyboardAvoidingView, Platform } from 'react-native';

interface Props {
  title: string;
  onClose: () => void;
  onSave?: () => void;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  error?: string;
  children: React.ReactNode;
  dialogs?: React.ReactNode;
  list?: boolean;
}

export function FormModal({ title, onClose, onSave, confirmText = 'Сохранить', cancelText = 'Отмена',
  destructive, error, children, dialogs, list }: Props) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.container}>
          <Text style={styles.title}>{title}</Text>
          <View style={styles.divider} />
          {list ? children : (
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          )}
          {!!error && <Text style={styles.error}>{error}</Text>}
          <View style={styles.actions}>
            <Pressable style={styles.cancelButton} onPress={onClose}>
              <Text style={styles.cancelButtonText}>{cancelText}</Text>
            </Pressable>
            {onSave && (
              <Pressable style={[styles.saveButton, destructive && styles.destructive]} onPress={onSave}>
                <Text style={styles.saveButtonText}>{confirmText}</Text>
              </Pressable>
            )}
          </View>
        </View>
        {dialogs}
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const styles = StyleSheet.create({
  error: { color: '#BD4E4E', marginVertical: 6 },
  destructive: { backgroundColor: '#BD4E4E', borderColor: '#BD4E4E' },
  overlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.4)', justifyContent: 'center', alignItems: 'center' },
  container: { width: 320, maxWidth: '94%', maxHeight: '90%', backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#D9D9D9' },
  title: { fontSize: 18, fontWeight: '600', color: '#000000', marginBottom: 12 },
  divider: { height: 1, backgroundColor: 'rgba(0, 0, 0, 0.15)', marginBottom: 16 }, // ПОЛОСКА
  inputLabel: { fontSize: 14, fontWeight: '500', color: '#000000', marginBottom: 8 },
  input: {
    width: '100%',
    height: 31,
    backgroundColor: '#E5F0ED',
    borderWidth: 1,
    borderColor: '#116F63',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 16,
    color: '#000000',
  },
  inputPressable: {
    width: '100%',
    height: 31,
    backgroundColor: '#E5F0ED',
    borderWidth: 1,
    borderColor: '#116F63',
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16
  },
  inputText: { fontSize: 13, fontWeight: '500', color: '#000000' },
  placeholder: { color: 'rgba(118, 112, 112, 0.5)' }, // ОДИНАКОВЫЙ СЕРЫЙ ЦВЕТ
  icon: { width: 16, height: 16 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, gap: 10 },
  cancelButton: { flex: 1, height: 39, backgroundColor: '#E5F0ED', borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  cancelButtonText: { fontSize: 13, fontWeight: '500', color: '#116F63' },
  saveButton: { flex: 1, height: 39, backgroundColor: '#116F63', borderRadius: 8, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#2D871F' },
  saveButtonText: { fontSize: 13, fontWeight: '500', color: '#FFFFFF' },
});
