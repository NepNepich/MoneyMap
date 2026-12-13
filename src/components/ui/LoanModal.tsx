import React, { useRef, useState } from 'react';
import { View, ScrollView, Text, StyleSheet, Modal, Pressable, TouchableWithoutFeedback, TextInput, Image } from 'react-native';
import { toIsoDate, useOperations } from '../../context/OperationsContext';
import { formatKopecks, parseAmountToKopeyks } from '../../utils/money';
import { parseRate } from '../../utils/articles';
import { MoneyInput } from './MoneyInput';
import { parseDate, type NotificationSettings } from '../../utils/schedule';
import { CalendarModal } from './CalendarModal';
import { NotificationSettingsModal } from './NotificationSettingsModal';

const iconCalendar = require('../../assets/icon-calendar-green.png');
const iconArrowUpGreen = require('../../assets/icon-arrow-up-green.png');
const iconArrowUpGray = require('../../assets/icon-arrow-up-gray.png');
const iconArrowDownGreen = require('../../assets/icon-arrow-down-green.png');
const iconArrowDownGray = require('../../assets/icon-arrow-down-gray.png');
const iconChevronRight = require('../../assets/icon-chevron-right.png');
const iconChevronDown = require('../../assets/icon-chevron-down.png');

interface LoanModalProps {
  onClose: () => void;
  articleId?: string;
  initialDate: string;
  initialIsFact: boolean;
  planId: string;
}


export const LoanModal: React.FC<LoanModalProps> = ({
  onClose, articleId, initialDate, initialIsFact, planId,
}) => {
  const { articles, addOperation } = useOperations();
  const options = articles.filter(article => article.type === 'credit');
  const [selectedId, setSelectedId] = useState(articleId ?? '');
  const selected = options.find(article => article.id === selectedId);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const [isFact, setIsFact] = useState(initialIsFact);
  const [loanType, setLoanType] = useState<'get' | 'pay'>('pay');
  
  const [amount, setAmount] = useState('');
  const [percent, setPercent] = useState('');
  const [startDate, setStartDate] = useState(initialDate);
  const [endDate, setEndDate] = useState(initialDate);
  const [comment, setComment] = useState('');
  
  const [isLoansOpen, setIsLoansOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationSettings>();
  const [isNotificationVisible, setIsNotificationVisible] = useState(false);

  const [isStartCalendar, setIsStartCalendar] = useState(false);
  const [isEndCalendar, setIsEndCalendar] = useState(false);

  const handleSave = () => {
    if (saving.current) return;
    if (!selected) return setError('Выберите кредит');
    const value = parseAmountToKopeyks(amount);
    if (value === null || value <= 0) return setError('Введите сумму больше нуля с точностью до копеек');
    const rate = parseRate(percent || selected.rate);
    if (loanType === 'get' && rate === null) return setError('Проверьте процентную ставку');
    if (loanType === 'get' && toIsoDate(endDate) < toIsoDate(startDate)) {
      return setError('Дата погашения раньше даты получения');
    }
    saving.current = true;
    const problem = addOperation({
      articleId: selected.id, amount: formatKopecks(value), comment,
      ...(isFact ? { isFact: true as const } : { isFact: false as const, planId }),
      action: loanType, notifications,
      date: toIsoDate(loanType === 'get' ? startDate : endDate),
      repaymentDate: loanType === 'get' ? toIsoDate(endDate) : undefined,
      rate: loanType === 'get' ? rate ?? selected.rate : undefined,
    });
    if (problem) {
      saving.current = false;
      setError(problem);
      return;
    }
    onClose();
  };

  return (
    <>
      <Modal visible onRequestClose={onClose} transparent={true} animationType="fade">
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.overlay}>
            <TouchableWithoutFeedback>
              <View style={styles.container}>
                <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                
                <Text style={styles.title}>Добавить операцию</Text>
                <View style={styles.divider} />

                <Text style={styles.inputLabel}>Тип операции</Text>
                
                {/* ПЕРЕКЛЮЧАТЕЛЬ ФАКТ/ПЛАН */}
                <View style={styles.toggleContainer}>
                  <Pressable 
                    style={[styles.toggleButton, isFact && styles.toggleButtonActive]} 
                    disabled={!initialIsFact} onPress={() => setIsFact(true)}
                  >
                    <Text style={[styles.toggleText, isFact && styles.toggleTextActive]}>Фактическая</Text>
                  </Pressable>
                  <Pressable 
                    style={[styles.toggleButton, !isFact && styles.toggleButtonActive]} 
                    onPress={() => setIsFact(false)}
                  >
                    <Text style={[styles.toggleText, !isFact && styles.toggleTextActive]}>Плановая</Text>
                  </Pressable>
                </View>

                <Text style={styles.inputLabel}>Тип операции</Text>
                {/* ПЕРЕКЛЮЧАТЕЛЬ ПОЛУЧЕНИЕ / ПОГАШЕНИЕ */}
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
                      Получение займа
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
                      Погашение долга
                    </Text>
                  </Pressable>
                </View>

                {/* ВЫПАДАЮЩИЙ СПИСОК ЗАЙМОВ */}
                <Text style={styles.inputLabel}>Кредит / займ</Text>
                <View style={styles.dropdownWrapper}>
                  <Pressable style={styles.inputPressable} onPress={() => setIsLoansOpen(!isLoansOpen)}>
                    <Text style={styles.inputText}>{selected?.name ?? 'Выберите кредит'}</Text>
                    <Image source={iconChevronDown} style={styles.iconSmall} />
                  </Pressable>
                  {isLoansOpen && (
                    <View style={styles.dropdownList}>
                      {!options.length && <Text style={styles.dropdownText}>Сначала добавьте кредит</Text>}
                    {options.map((loan) => (
                        <Pressable 
                          key={loan.id}
                          style={styles.dropdownItem} 
                          onPress={() => {
                            setSelectedId(loan.id);
                            setError('');
                            setPercent(loan.rate);
                            setIsLoansOpen(false);
                          }}
                        >
                          <Text style={styles.dropdownText}>{loan.name}</Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>

                {/* ПОЛЯ ДЛЯ ПОЛУЧЕНИЯ */}
                {loanType === 'get' && (
                  <>
                    <Text style={styles.inputLabel}>Сумма, ₽</Text>
                    <MoneyInput style={styles.input} value={amount} onChangeText={setAmount} placeholder="20 000,00" placeholderTextColor="rgba(0,0,0,0.4)" />

                    <Text style={styles.inputLabel}>Процентная ставка, %</Text>
                    <TextInput style={styles.input} value={percent} onChangeText={setPercent} placeholder={selected?.rate ?? "12"} placeholderTextColor="rgba(0,0,0,0.4)" keyboardType="numeric" />

                    <View style={styles.datesRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Дата получения</Text>
                        <Pressable style={styles.inputPressable} onPress={() => setIsStartCalendar(true)}>
                          <Text style={[styles.inputText, !startDate && styles.placeholder]}>{startDate || '11.12.2026'}</Text>
                          <Image source={iconCalendar} style={styles.iconSmall} />
                        </Pressable>
                      </View>
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={styles.inputLabel}>Дата погашения</Text>
                        <Pressable style={styles.inputPressable} onPress={() => setIsEndCalendar(true)}>
                          <Text style={[styles.inputText, !endDate && styles.placeholder]}>{endDate || '12.12.2026'}</Text>
                          <Image source={iconCalendar} style={styles.iconSmall} />
                        </Pressable>
                      </View>
                    </View>
                  </>
                )}

                {/* ПОЛЯ ДЛЯ ПОГАШЕНИЯ */}
                {loanType === 'pay' && (
                  <>
                    <Text style={styles.inputLabel}>Сумма погашения, ₽</Text>
                    <MoneyInput style={styles.input} value={amount} onChangeText={setAmount} placeholder="5 000,00" placeholderTextColor="rgba(0,0,0,0.4)" />

                    <Text style={styles.inputLabel}>Дата погашения</Text>
                    <Pressable style={styles.inputPressable} onPress={() => setIsEndCalendar(true)}>
                      <Text style={[styles.inputText, !endDate && styles.placeholder]}>{endDate || '12.12.2026'}</Text>
                      <Image source={iconCalendar} style={styles.iconSmall} />
                    </Pressable>

                    {/* ИНФОРМАЦИОННАЯ ПЛАШКА (СЛЕВА СЕРЫЙ ТЕКСТ, СПРАВА ЗЕЛЕНАЯ СУММА) */}
                    <View style={styles.remainingDebtContainer}>
                      <Text style={styles.remainingDebtLabel}>Начальный долг</Text>
                      <Text style={styles.remainingDebtAmount}>{selected ? formatKopecks(selected.initialKopecks).replace('.', ',') + ' ₽' : '—'}</Text>
                    </View>
                  </>
                )}

                <Text style={styles.inputLabel}>Уведомления</Text>
                <Pressable style={styles.notificationBox} onPress={() => setIsNotificationVisible(true)}>
                  <Text style={styles.notificationText}>Настроить уведомления</Text>
                  <View style={styles.notificationRight}>
                    <Text style={styles.statusText}>{notifications?.enabled ? 'ВКЛ' : 'ВЫКЛ'}</Text>
                    <Image source={iconChevronRight} style={styles.iconSmall} />
                  </View>
                </Pressable>

                <TextInput style={styles.input} value={comment} onChangeText={setComment} placeholder="Введите комментарий" placeholderTextColor="rgba(0,0,0,0.4)" />

                {error !== '' && <Text style={{ color: '#BD4E4E' }}>{error}</Text>}
                <View style={styles.actions}>
                  <Pressable style={styles.cancelButton} onPress={onClose}>
                    <Text style={styles.cancelButtonText}>Отмена</Text>
                  </Pressable>
                  <Pressable style={styles.saveButton} onPress={handleSave}>
                    <Text style={styles.saveButtonText}>Сохранить</Text>
                  </Pressable>
                </View>

                </ScrollView>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
        <CalendarModal visible={isStartCalendar} value={parseDate(startDate)}
          onClose={() => setIsStartCalendar(false)} onSave={d => setStartDate(`${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`)} />
        <CalendarModal visible={isEndCalendar} value={parseDate(endDate)} minimumDate={loanType === 'get' ? parseDate(startDate) : undefined}
          onClose={() => setIsEndCalendar(false)} onSave={d => setEndDate(`${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`)} />
      
        <NotificationSettingsModal visible={isNotificationVisible} value={notifications}
          onClose={() => setIsNotificationVisible(false)} onSave={setNotifications} />
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.4)', justifyContent: 'center', alignItems: 'center' },
  container: { width: 320, maxWidth: '94%', maxHeight: '90%', backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#D9D9D9' },
  title: { fontSize: 18, fontWeight: '600', color: '#000000', marginBottom: 12 },
  divider: { height: 1, backgroundColor: 'rgba(0, 0, 0, 0.15)', marginBottom: 16 },
  inputLabel: { fontSize: 14, fontWeight: '500', color: '#000000', marginBottom: 8 },
  
  toggleContainer: { flexDirection: 'row', backgroundColor: '#E5F0ED', borderRadius: 8, padding: 4, marginBottom: 16 },
  toggleButton: { flex: 1, height: 60, justifyContent: 'center', alignItems: 'center', borderRadius: 8 },
  toggleButtonActive: { backgroundColor: '#116F63' },
  toggleText: { fontSize: 14, fontWeight: '600', color: '#116F63' },
  toggleTextActive: { color: '#FFFFFF' },

  loanTypeContainer: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  loanTypeButton: { flex: 1, height: 54, backgroundColor: '#E5F0ED', borderRadius: 8, justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 4, paddingHorizontal: 4 },
  loanTypeButtonActive: { borderWidth: 1, borderColor: '#16805B' },
  loanTypeIcon: { width: 16, height: 16 },
  loanTypeText: { fontSize: 12, fontWeight: '600', textAlign: 'center' },

  input: { width: '100%', height: 42, backgroundColor: '#E5F0ED', borderWidth: 1, borderColor: '#116F63', borderRadius: 8, paddingHorizontal: 12, fontSize: 13, fontWeight: '500', marginBottom: 16, color: '#000000' },
  inputPressable: { width: '100%', height: 42, backgroundColor: '#E5F0ED', borderWidth: 1, borderColor: '#116F63', borderRadius: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  inputText: { fontSize: 13, fontWeight: '500', color: '#000000' },
  placeholder: { color: 'rgba(0,0,0,0.4)' },
  iconSmall: { width: 16, height: 16 },
  
  dropdownWrapper: { position: 'relative', marginBottom: 16, zIndex: 10 },
  dropdownList: { backgroundColor: '#E5F0ED', borderRadius: 8, borderWidth: 1, borderColor: '#116F63', zIndex: 20 },
  dropdownItem: { paddingVertical: 12, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.05)' },
  dropdownText: { fontSize: 13, fontWeight: '500', color: '#000000' },

  datesRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  
  // ПЛАШКА ОСТАТКА ДОЛГА
  remainingDebtContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8F9FA', // Очень светлый серый фон
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  remainingDebtLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(0, 0, 0, 0.4)', // Серый текст
  },
  remainingDebtAmount: {
    fontSize: 16,
    fontWeight: '600',
    color: '#16805B', // Зеленая сумма
  },

  notificationBox: { width: '100%', height: 42, backgroundColor: '#E5F0ED', borderRadius: 8, paddingHorizontal: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  notificationText: { fontSize: 13, fontWeight: '500', color: '#000000' },
  notificationRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusText: { fontSize: 13, fontWeight: '500', color: '#16805B' },

  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, gap: 10 },
  cancelButton: { flex: 1, height: 39, backgroundColor: '#E5F0ED', borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  cancelButtonText: { fontSize: 13, fontWeight: '500', color: '#116F63' },
  saveButton: { flex: 1, height: 39, backgroundColor: '#116F63', borderRadius: 8, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#2D871F' },
  saveButtonText: { fontSize: 13, fontWeight: '500', color: '#FFFFFF' },
});
