
import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  TouchableWithoutFeedback,
  TextInput,
  Image,
  ScrollView,
} from 'react-native';

import { usePathname, useRouter } from 'expo-router';
import { useOperations } from '../../context/OperationsContext';
import { useAccounts, formatAccountBalance } from '../../context/AccountsContext';
import type { PlannedOperation, ActualOperation, ActualType } from '../../utils/finance';
import { articleLabels, type Article } from '../../utils/articles';
import { CalendarModal } from './CalendarModal';
import { MoneyInput } from './MoneyInput';
import { RecurrenceModal } from './RecurrenceModal';
import { NotificationSettingsModal } from './NotificationSettingsModal';
import { SelectModal } from './SelectModal';
import { displayDate, localDateKey, parseDate, recurrenceLabel, type RecurrenceRule, type NotificationSettings } from '../../utils/schedule';
import {
  parseAmountToKopeyks,
  formatKopecks,
} from '../../utils/money';

const iconCalendarSmall = require('../../assets/icon-calendar-green.png');
const iconChevronRight = require('../../assets/icon-chevron-right.png');
const iconChevronDown = require('../../assets/icon-chevron-down.png');

interface AddOperationModalProps {
  visible: boolean;
  onClose: () => void;
  article?: Article;
  editing?: (ActualOperation | PlannedOperation) & { id: string };
  initialType?: ActualType;
  initialIsFact?: boolean;
  lockMode?: boolean;
  initialDate?: string;
}

export const AddOperationModal: React.FC<AddOperationModalProps> = (props) =>
  props.visible ? <OperationForm {...props} /> : null;

const OperationForm: React.FC<AddOperationModalProps> = ({
  onClose,
  article,
  editing,
  initialType,
  initialDate,
  initialIsFact = true,
  lockMode = false,
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const [origin] = useState(pathname);
  const { accounts } = useAccounts();
  const { articles, addOperation, updateOperation, plans, activePlanId, getPlan } = useOperations();
  const [planId, setPlanId] = useState(editing?.planId ?? activePlanId);
  const [isPlanOpen, setIsPlanOpen] = useState(false);
  const plan = getPlan(planId);
  const fixed = lockMode || !!editing;
  const [type, setType] = useState<ActualType>(editing?.type ?? initialType ?? (article?.type === 'expense' ? 'expense' : 'income'));
  const [accountId, setAccountId] = useState(editing?.accountId ?? '');
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const selectedAccount = accounts.find(item => item.id === accountId);
  const [isFact, setIsFact] = useState(editing?.isFact ?? initialIsFact);
  const [comment, setComment] = useState(editing?.comment ?? '');
  const [amount, setAmount] = useState(editing?.amount.replace('.', ',') ?? '');
  const [date, setDate] = useState(() => editing ? displayDate(editing.date) : initialDate ?? displayDate(localDateKey(new Date())));
  const [amountError, setAmountError] = useState('');

  const [isCalendarVisible, setIsCalendarVisible] = useState(false);

  const [recurrence, setRecurrence] = useState<RecurrenceRule>((editing && !editing.isFact && editing.recurrence) || { frequency: 'none', custom: false, interval: 1 });
  const [isRegularityOpen, setIsRegularityOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationSettings | undefined>(editing && !editing.isFact ? editing.notifications : undefined);
  const [isNotificationVisible, setIsNotificationVisible] = useState(false);

  const [selectedId, setSelectedId] = useState(editing?.articleId ?? article?.id ?? '');
  const articleOptions = articles.filter(item => item.type === type);
  const selectedArticle = articleOptions.find(item => item.id === selectedId);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [isArticleOpen, setIsArticleOpen] = useState(false);
  const [error, setError] = useState('');

  const handleSave = () => {
    if (saving.current) return;
    if (!isFact && !plan) return setError('Выберите существующий финансовый план');
    if (isFact && !selectedAccount) return setError(accountId ? 'Счет не найден. Выберите другой счет' : 'Выберите счет');
    if (!selectedArticle) return setError(selectedId ? 'Выберите статью подходящего типа' : 'Выберите статью');
    const kopecks = parseAmountToKopeyks(amount);
    if (kopecks === null || kopecks <= 0) {
      setError('');
      setAmountError('Введите сумму больше нуля с точностью до копеек');
      return;
    }
    const day = parseDate(date);
    if (!day) return setError('Выберите дату операции');

    saving.current = true;
    setBusy(true);
    let problem: string | null;
    try {
      const fields = { type, articleId: selectedId, amount: formatKopecks(kopecks), date: localDateKey(day), comment };
      const data: ActualOperation | PlannedOperation = isFact
        ? { ...fields, isFact: true, accountId }
        : { ...fields, isFact: false, planId, recurrence, notifications };
      problem = editing ? updateOperation(editing.id, data) : addOperation(data);
    } catch {
      problem = 'Не удалось сохранить операцию. Попробуйте еще раз';
    }
    if (problem) {
      setError(problem);
      setBusy(false);
      saving.current = false;
      return;
    }
    onClose();
  };

  const createAccount = () => router.push('/add-account');
  const createCategory = () => router.push({ pathname: '/add-category', params: { category: type } });

  // При переходе к созданию счета или статьи оставляем черновик смонтированным.
  if (origin !== pathname) return null;

  return (
    <>
      <Modal
        visible
        transparent={true}
        animationType="fade"
        onRequestClose={onClose}
      >
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.overlay}>
            <TouchableWithoutFeedback>
              <View style={styles.container}>
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled={true}
                  keyboardShouldPersistTaps="handled"
                >
                  {/* ЗАГОЛОВОК */}
                  <View style={styles.headerWithLine}>
                    <Text style={styles.title}>
                      {editing ? 'Редактировать операцию' : 'Добавить операцию'}
                    </Text>
                  </View>

                  {!isFact && (
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>План</Text>
                      <Pressable disabled={fixed} style={styles.articleSelector} onPress={() => setIsPlanOpen(true)}>
                        <Text style={styles.infoValue} numberOfLines={1}>{plan?.name ?? 'Выберите план'}</Text>
                        {!fixed && <Image source={iconChevronDown} style={styles.chevronIcon} resizeMode="contain" />}
                      </Pressable>
                    </View>
                  )}
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Статья</Text>
                    <Pressable style={styles.articleSelector} onPress={() => setIsArticleOpen(true)}>
                      <Text style={styles.infoValue} numberOfLines={1}>
                        {selectedArticle?.name ?? 'Выберите статью'}
                      </Text>
                      <Image source={iconChevronDown} style={styles.chevronIcon} resizeMode="contain" />
                    </Pressable>
                  </View>
                  {!articleOptions.length && (
                    <Pressable onPress={createCategory}>
                      <Text style={styles.link}>Создайте категорию {type === 'income' ? 'дохода' : 'расхода'}</Text>
                    </Pressable>
                  )}

                  <Text style={styles.inputLabel}>Тип операции</Text>
                  <View style={styles.toggleContainer}>
                    {(['income', 'expense'] as const).map(kind => (
                      <Pressable key={kind} accessibilityRole="radio" accessibilityState={{ checked: type === kind }}
                        style={[styles.toggleButton, type === kind && styles.toggleButtonActive]}
                        onPress={() => {
                          if (type !== kind) {
                            setType(kind);
                            setSelectedId('');
                            setError('');
                          }
                        }}>
                        <Text style={[styles.toggleText, type === kind && styles.toggleTextActive]}>
                          {articleLabels[kind]}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.inputLabel}>Вид операции</Text>
                  <View style={styles.toggleContainer}>
                    <Pressable
                      style={[
                        styles.toggleButton,
                        isFact && styles.toggleButtonActive,
                      ]}
                      disabled={fixed}
                      onPress={() => { setIsFact(true); setError(''); }}
                    >
                      <Text
                        style={[
                          styles.toggleText,
                          isFact && styles.toggleTextActive,
                        ]}
                      >
                        Фактическая
                      </Text>
                    </Pressable>

                    <Pressable
                      style={[
                        styles.toggleButton,
                        !isFact && styles.toggleButtonActive,
                      ]}
                      disabled={fixed}
                      onPress={() => { setIsFact(false); setError(''); }}
                    >
                      <Text
                        style={[
                          styles.toggleText,
                          !isFact && styles.toggleTextActive,
                        ]}
                      >
                        Плановая
                      </Text>
                    </Pressable>
                  </View>

                  {isFact && (
                    <>
                      <Text style={styles.inputLabel}>
                        {type === 'income' ? 'Счет зачисления' : 'Счет списания'}
                      </Text>
                      {accounts.length ? (
                        <Pressable style={styles.dropdownInput} onPress={() => setIsAccountOpen(true)}>
                          <Text numberOfLines={1} style={[styles.inputText, { flexShrink: 1 }]}>
                            {selectedAccount ? `${selectedAccount.title} · ${formatAccountBalance(selectedAccount.balanceKopecks)}` : 'Выберите счет'}
                          </Text>
                          <Image source={iconChevronDown} style={styles.chevronIcon} resizeMode="contain" />
                        </Pressable>
                      ) : (
                        <Pressable onPress={createAccount}>
                          <Text style={styles.link}>Сначала добавьте хотя бы один счет</Text>
                        </Pressable>
                      )}
                    </>
                  )}
                  {/* ДАТА */}
                  <Text style={styles.inputLabel}>
                    Дата операции
                  </Text>

                  <Pressable
                    style={styles.dateInput}
                    onPress={() => setIsCalendarVisible(true)}
                  >
                    <Text style={styles.dateText}>
                      {date}
                    </Text>

                    <Image
                      source={iconCalendarSmall}
                      style={styles.smallIcon}
                      resizeMode="contain"
                    />
                  </Pressable>

                  {/* КОММЕНТАРИЙ */}
                  <Text style={styles.inputLabel}>
                    Комментарий
                  </Text>

                  <TextInput
                    style={[styles.input, styles.comment]}
                    multiline
                    value={comment}
                    onChangeText={setComment}
                    placeholder="Введите комментарий"
                    placeholderTextColor="rgba(118, 112, 112, 0.5)"
                  />

                  {/* НАСТРОЙКИ ПЛАНОВОЙ ОПЕРАЦИИ */}
                  {!isFact && (
                    <>
                      <Text style={styles.inputLabel}>
                        В таблице учитывается одна операция. Автоповтор и системные уведомления пока недоступны.
                      </Text>
                      <Text style={styles.inputLabel}>
                        Регулярность
                      </Text>

                      <Pressable
                        style={styles.dropdownInput}
                        onPress={() =>
                          setIsRegularityOpen(!isRegularityOpen)
                        }
                      >
                        <Text style={styles.inputText}>
                          {recurrenceLabel(recurrence)}
                        </Text>

                        <Image
                          source={iconChevronDown}
                          style={styles.chevronIcon}
                          resizeMode="contain"
                        />
                      </Pressable>

                      <Text style={styles.inputLabel}>
                        Уведомления
                      </Text>

                      <Pressable style={styles.notificationBox} onPress={() => setIsNotificationVisible(true)}>
                        <Text style={styles.notificationText}>
                          Настроить уведомления
                        </Text>

                        <View style={styles.notificationRight}>
                          <Text style={styles.statusText}>
                            {notifications?.enabled ? 'ВКЛ' : 'ВЫКЛ'}
                          </Text>

                          <Image
                            source={iconChevronRight}
                            style={styles.chevronIcon}
                            resizeMode="contain"
                          />
                        </View>
                      </Pressable>
                    </>
                  )}

                  {/* СУММА */}
                  <Text style={styles.inputLabel}>
                    Сумма, ₽
                  </Text>

                  <MoneyInput
                    style={styles.input}
                    error={amountError}
                    value={amount}
                    onChangeText={(text) => {
                      setAmount(text);
                      setAmountError('');
                      setError('');
                    }}
                    keyboardType="decimal-pad"
                    placeholder="Введите сумму"
                    placeholderTextColor="rgba(118, 112, 112, 0.5)"
                  />

                  {!!error && <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>}
                  {/* КНОПКИ */}
                  <View style={styles.actions}>
                    <Pressable
                      style={styles.cancelButton}
                      onPress={onClose}
                    >
                      <Text style={styles.cancelButtonText}>
                        Отмена
                      </Text>
                    </Pressable>

                    <Pressable
                      disabled={busy}
                      style={[styles.saveButton, (busy) && { opacity: 0.5 }]}
                      onPress={handleSave}
                    >
                      <Text style={styles.saveButtonText}>
                        Сохранить
                      </Text>
                    </Pressable>
                  </View>
                </ScrollView>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
        <CalendarModal visible={isCalendarVisible} value={parseDate(date)}
          onClose={() => setIsCalendarVisible(false)}
          onSave={d => { setDate(displayDate(localDateKey(d))); setError(''); }} />
        <SelectModal visible={isPlanOpen} title="Выберите план" items={plans}
          selectedKey={planId} getKey={item => item.id} getLabel={item => item.name}
          onSelect={item => { setPlanId(item.id); setError(''); }} onClose={() => setIsPlanOpen(false)} />
        <SelectModal visible={isAccountOpen} title="Выберите счет" items={accounts}
          selectedKey={accountId} getKey={item => item.id}
          getLabel={item => `${item.title} · ${formatAccountBalance(item.balanceKopecks)}`}
          create={{ label: 'Добавить счет', onPress: createAccount }}
          onSelect={item => { setAccountId(item.id); setError(''); }} onClose={() => setIsAccountOpen(false)} />
        <SelectModal visible={isArticleOpen} title="Выберите статью" items={articleOptions}
          selectedKey={selectedId} getKey={item => item.id}
          getLabel={item => `${item.name} · ${articleLabels[item.type]}`}
          emptyText="Сначала добавьте статью"
          create={{ label: 'Добавить статью', onPress: createCategory }}
          onSelect={item => { setSelectedId(item.id); setError(''); }} onClose={() => setIsArticleOpen(false)} />
        <RecurrenceModal visible={isRegularityOpen} value={recurrence} startDate={parseDate(date)}
          onClose={() => setIsRegularityOpen(false)} onSave={setRecurrence} />
        <NotificationSettingsModal visible={isNotificationVisible} value={notifications}
          onClose={() => setIsNotificationVisible(false)} onSave={setNotifications} />
      </Modal>
    </>
  );
};

// СТИЛИ
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  container: {
    width: 320,
    maxHeight: '90%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#D9D9D9',
  },

  headerWithLine: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.15)',
    paddingBottom: 12,
    marginBottom: 16,
    width: '100%',
  },

  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000000',
  },

  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 16,
  },

  link: { fontSize: 14, color: '#116F63', textDecorationLine: 'underline', marginBottom: 16 },
  comment: { height: 'auto', minHeight: 31, maxHeight: 100, paddingVertical: 6 },
  infoLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(0, 0, 0, 0.3)',
  },

  infoValue: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '500',
    color: '#000000',
  },

  // Выбор статьи
  articleSelector: {
    maxWidth: '76%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  errorText: {
    color: '#BD4E4E',
    marginBottom: 12,
    fontSize: 12,
  },

  inputLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#000000',
    marginBottom: 8,
  },

  toggleContainer: {
    flexDirection: 'row',
    backgroundColor: '#E5F0ED',
    borderRadius: 8,
    padding: 4,
    marginBottom: 16,
  },

  toggleButton: {
    flex: 1,
    height: 60,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },

  toggleButtonActive: {
    backgroundColor: '#116F63',
  },

  toggleText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#116F63',
  },

  toggleTextActive: {
    color: '#FFFFFF',
  },

  dateInput: {
    width: 145,
    height: 31,
    backgroundColor: '#E5F0ED',
    borderWidth: 1,
    borderColor: '#116F63',
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    marginBottom: 16,
  },

  dateText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#000000',
  },

  smallIcon: {
    width: 16,
    height: 16,
  },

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

  dropdownInput: {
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
    marginBottom: 8,
  },

  inputText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#000000',
  },

  notificationBox: {
    width: '100%',
    height: 39,
    backgroundColor: '#E5F0ED',
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },

  notificationText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#000000',
  },

  notificationRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  statusText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#16805B',
  },

  chevronIcon: {
    width: 12,
    height: 12,
  },

  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: 10,
  },

  cancelButton: {
    flex: 1,
    height: 39,
    backgroundColor: '#E5F0ED',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },

  cancelButtonText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#116F63',
  },

  saveButton: {
    flex: 1,
    height: 39,
    backgroundColor: '#116F63',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2D871F',
  },

  saveButtonText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#FFFFFF',
  },
});
