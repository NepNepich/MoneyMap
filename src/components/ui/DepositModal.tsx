import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';


// Секция общей формы. Сохранение и проверка полей выполняются в AddOperationModal.
export function DepositActions({ actionType, setActionType }: {
  actionType: 'deposit' | 'withdraw';
  setActionType: (action: 'deposit' | 'withdraw') => void;
}) {
  return (
    <View style={styles.loanTypeContainer}>
      <Pressable
        style={[styles.loanTypeButton, actionType === 'deposit' && styles.loanTypeButtonActive]}
        onPress={() => setActionType('deposit')}
      >
        <Text style={[styles.loanTypeText, { color: actionType === 'deposit' ? '#FFFFFF' : '#116F63' }]}>Пополнить</Text>
      </Pressable>
      <Pressable
        style={[styles.loanTypeButton, actionType === 'withdraw' && styles.loanTypeButtonActive]}
        onPress={() => setActionType('withdraw')}
      >
        <Text style={[styles.loanTypeText, { color: actionType === 'withdraw' ? '#FFFFFF' : '#116F63' }]}>Снять</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  loanTypeContainer: { flexDirection: 'row', marginBottom: 16, backgroundColor: '#E5F0ED', borderRadius: 8, padding: 4 },
  loanTypeButton: { flex: 1, height: 46, borderRadius: 6, justifyContent: 'center', alignItems: 'center' },
  loanTypeButtonActive: { backgroundColor: '#116F63' },
  loanTypeText: { fontSize: 14, fontWeight: '600' },
});
