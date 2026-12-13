import React from 'react';
import { View, Text, StyleSheet, Pressable, Image } from 'react-native';
const iconArrowUpGreen = require('../../assets/icon-arrow-up-green.png');
const iconArrowUpGray = require('../../assets/icon-arrow-up-gray.png');
const iconArrowDownGreen = require('../../assets/icon-arrow-down-green.png');
const iconArrowDownGray = require('../../assets/icon-arrow-down-gray.png');

// Секция общей формы. Сохранение и проверка полей выполняются в AddOperationModal.
export function LoanActions({ loanType, setLoanType }: {
  loanType: 'get' | 'pay';
  setLoanType: (action: 'get' | 'pay') => void;
}) {
  return (
    <View style={styles.loanTypeContainer}>
      <Pressable
        style={[styles.loanTypeButton, loanType === 'get' && styles.loanTypeButtonActive]}
        onPress={() => setLoanType('get')}
      >
        <Image
          source={loanType === 'get' ? iconArrowUpGreen : iconArrowUpGray}
          style={styles.loanTypeIcon}
        />
        <Text style={[styles.loanTypeText, { color: loanType === 'get' ? '#16805B' : 'rgba(0, 0, 0, 0.4)' }]}>
          Получить заем
        </Text>
      </Pressable>

      <Pressable
        style={[styles.loanTypeButton, loanType === 'pay' && styles.loanTypeButtonActive]}
        onPress={() => setLoanType('pay')}
      >
        <Image
          source={loanType === 'pay' ? iconArrowDownGreen : iconArrowDownGray}
          style={styles.loanTypeIcon}
        />
        <Text style={[styles.loanTypeText, { color: loanType === 'pay' ? '#16805B' : 'rgba(0, 0, 0, 0.4)' }]}>
          Погасить заем
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  loanTypeContainer: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  loanTypeButton: { flex: 1, height: 54, backgroundColor: '#E5F0ED', borderRadius: 8, justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 4, paddingHorizontal: 4 },
  loanTypeButtonActive: { borderWidth: 1, borderColor: '#16805B' },
  loanTypeIcon: { width: 16, height: 16 },
  loanTypeText: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
});
