import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, TouchableWithoutFeedback, TextInput } from 'react-native';
import { MoneyInput } from './MoneyInput';
import { parseAmountToKopeyks, formatKopecks } from '../../utils/money';

interface EditOperationModalProps {
  visible: boolean;
  onClose: () => void;
  initialData: { amount: string; comment: string; date: string } | null;
  articleName: string;
  modeLabel: string;
  onSave: (newAmount: string, newComment: string) => string | null;
}

// Функция форматирования даты (например, "8 ноября")
const formatDateToRussian = (dateStr: string) => {
  if (!dateStr) return '';
  const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  // Предполагаем, что дата приходит в формате YYYY-MM-DD или DD.MM
  const parts = dateStr.includes('-') ? dateStr.split('-') : dateStr.split('.');
  if (parts.length >= 2) {
    const day = parseInt(parts[2] || parts[0]);
    const monthIndex = parseInt(parts[1]) - 1;
    return `${day} ${months[monthIndex]}`;
  }
  return dateStr;
};

export const EditOperationModal = (props: EditOperationModalProps) =>
  props.visible ? <EditForm {...props} /> : null;

const EditForm: React.FC<EditOperationModalProps> = ({
  visible, onClose, initialData, articleName, modeLabel, onSave,
}) => {
  const [comment, setComment] = useState(initialData?.comment ?? '');
  const [amount, setAmount] = useState(initialData?.amount ?? '');
  const [amountError, setAmountError] = useState('');

  const handleSave = () => {
    const kopecks = parseAmountToKopeyks(amount);

    if (kopecks === null || kopecks <= 0) {
      setAmountError(
        'Введите сумму больше нуля, не более двух знаков после запятой'
      );
      return;
    }

    const problem = onSave(formatKopecks(kopecks), comment);
    if (problem) {
      setAmountError(problem);
      return;
    }
    onClose();
  };

  return (
    <Modal onRequestClose={onClose} visible={visible} transparent={true} animationType="fade">
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.container}>
              <Text style={styles.title}>Редактировать операцию</Text>
              
              {/* ПОЛОСКА-РАЗДЕЛИТЕЛЬ */}
              <View style={styles.divider} />

              <View style={styles.infoRow}>
                <View style={styles.infoColumnLeft}>
                  <Text style={styles.infoLabel}>Статья</Text>
                  <Text style={styles.infoLabel}>Дата</Text>
                  <Text style={styles.infoLabel}>Режим</Text>
                </View>
                <View style={styles.infoColumnRight}>
                  <Text style={styles.infoValue}>{articleName}</Text>
                  {/* ДАТА В ФОРМАТЕ "8 НОЯБРЯ" */}
                  <Text style={styles.infoValue}>{formatDateToRussian(initialData?.date || '2026-11-08')}</Text>
                  <Text style={styles.infoValue} numberOfLines={1}>{modeLabel}</Text>
                </View>
              </View>

              <View style={styles.divider} />{/* ЕЩЕ ОДНА ПОЛОСКА (если нужно) */}

              <Text style={styles.inputLabel}>Комментарий</Text>
              <TextInput 
                style={styles.input} 
                value={comment} 
                onChangeText={setComment} 
                placeholder="Введите новый комментарий" // СЕРЫЙ ТЕКСТ
                placeholderTextColor="rgba(118, 112, 112, 0.5)" // Цвет плейсхолдера
              />

              <Text style={styles.inputLabel}>Сумма, ₽</Text>
              <MoneyInput
                error={amountError}
                style={styles.input}
                value={amount}
                onChangeText={(text) => {
                  setAmount(text);
                  setAmountError('');
                }}
                keyboardType="decimal-pad"
                placeholder="Введите сумму"
                placeholderTextColor="rgba(118, 112, 112, 0.5)"
              />

              <View style={styles.actions}>
                <Pressable style={styles.cancelButton} onPress={onClose}>
                  <Text style={styles.cancelButtonText}>Отмена</Text>
                </Pressable>
                <Pressable style={styles.saveButton} onPress={handleSave}>
                  <Text style={styles.saveButtonText}>Сохранить</Text>
                </Pressable>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.4)', justifyContent: 'center', alignItems: 'center' },
  container: { width: 320, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#D9D9D9' },
  title: { fontSize: 18, fontWeight: '600', color: '#000000', marginBottom: 12 },
  divider: { height: 1, backgroundColor: 'rgba(0, 0, 0, 0.15)', marginBottom: 16 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, marginBottom: 16 },
  infoColumnLeft: { gap: 8 },
  infoColumnRight: { alignItems: 'flex-end', gap: 8 },
  infoLabel: { fontSize: 14, fontWeight: '500', color: 'rgba(0, 0, 0, 0.3)' },
  infoValue: { fontSize: 14, fontWeight: '600', color: '#000000' },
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
    color: '#000000', // Черный цвет для введенного текста
  },
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 'auto', gap: 10 },
  cancelButton: { flex: 1, height: 39, backgroundColor: '#E5F0ED', borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  cancelButtonText: { fontSize: 13, fontWeight: '500', color: '#116F63' },
  saveButton: { flex: 1, height: 39, backgroundColor: '#116F63', borderRadius: 8, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#2D871F' },
  saveButtonText: { fontSize: 13, fontWeight: '500', color: '#FFFFFF' },
});
