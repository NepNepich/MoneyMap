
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
import { formatAccountBalance } from '../../context/AccountsContext';
import { LoanActions } from './LoanModal';
import { DepositActions } from './DepositModal';
import { currentBalances } from '../../utils/operationTotals';
import { type PlannedOperation, type ActualOperation, type ActualType, type OperationKind } from '../../utils/finance';
import { parseRate, articleLabels, type Article } from '../../utils/articles';
import { repeats } from '../../utils/occurrences';
import { notificationAvailable } from '../../utils/localNotifications';
import { ConfirmModal } from './ConfirmModal';
import { CalendarModal } from './CalendarModal';
import { MoneyInput } from './MoneyInput';
import { RecurrenceModal } from './RecurrenceModal';
import { NotificationSettingsModal } from './NotificationSettingsModal';
import { SelectModal } from './SelectModal';
import { displayTime, displayDate, localDateKey, parseDate, recurrenceLabel, frequencies, type Frequency, type RecurrenceRule, type NotificationSettings } from '../../utils/schedule';
import {
  parseAmountToKopeyks,
  formatKopecks,
} from '../../utils/money';

const iconCalendarSmall = require('../../assets/icon-calendar-green.png');
const iconChevronRight = require('../../assets/icon-chevron-right.png');
const iconChevronDown = require('../../assets/icon-chevron-down.png');

const regularityOptions = [...Object.keys(frequencies) as Frequency[], 'custom'] as const;

interface AddOperationModalProps {
  visible: boolean;
  onClose: () => void;
  article?: Article;
  editing?: (ActualOperation | PlannedOperation) & { id: string };
  scheduleEdit?: boolean;
  posted?: boolean;
  initialType?: ActualType;
  initialPayment?: boolean;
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
  scheduleEdit,
  posted,
  initialType,
  initialPayment,
  initialDate,
  initialIsFact = true,
  lockMode = false,
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const [origin] = useState(pathname);
  const { articles, operations, addOperation, updateOperation, updateSchedule, plans, activePlanId, getPlan } = useOperations();
  const [planId, setPlanId] = useState(editing?.planId ?? activePlanId);
  const [isPlanOpen, setIsPlanOpen] = useState(false);
  const plan = getPlan(planId);
  const fixed = lockMode || !!editing;
  const [type, setType] = useState<ActualType>(editing?.type ?? initialType ?? article?.type ?? 'income');
  const [loanType, setLoanType] = useState<'get' | 'pay'>(editing?.action === 'pay' || initialPayment ? 'pay' : 'get');
  const [actionType, setActionType] = useState<'deposit' | 'withdraw'>(editing?.action === 'withdraw' ? 'withdraw' : 'deposit');
  const [interest, setInterest] = useState(editing?.interestKopecks ? formatKopecks(editing.interestKopecks).replace('.', ',') : '');
  const [rate, setRate] = useState(editing?.rate ?? '');
  const [due, setDue] = useState(editing?.repaymentDate ?? '');
  const [dueOpen, setDueOpen] = useState(false);
  const kind: OperationKind = type === 'credit' ? { type, action: loanType }
    : type === 'deposit' ? { type, action: actionType } : { type };
  const balances = React.useMemo(() => currentBalances(articles, operations), [articles, operations]);
  const [isFact, setIsFact] = useState(editing?.isFact ?? initialIsFact);
  const [comment, setComment] = useState(editing?.comment ?? '');
  const [amount, setAmount] = useState(editing?.amount.replace('.', ',') ?? '');
  const [date, setDate] = useState(() => editing ? displayDate(editing.date) : initialDate ?? displayDate(localDateKey(new Date())));
  const [amountError, setAmountError] = useState('');
  const [validAmount, setValidAmount] = useState(true);
  const [validInterest, setValidInterest] = useState(true);

  const [isCalendarVisible, setIsCalendarVisible] = useState(false);

  const [recurrence, setRecurrence] = useState<RecurrenceRule>(editing?.recurrence ?? { frequency: 'none', custom: false, interval: 1 });
  const [regularityPicker, setRegularityPicker] = useState<'list' | 'custom' | null>(null);
  const [notifications, setNotifications] = useState<NotificationSettings | undefined>(editing?.notifications);
  const [isNotificationVisible, setIsNotificationVisible] = useState(false);

  const [selectedId, setSelectedId] = useState(editing?.articleId ?? article?.id ?? '');
  const articleOptions = articles.filter(item => item.type === type);
  const selectedArticle = articleOptions.find(item => item.id === selectedId);
  const terms = selectedArticle && 'initialKopecks' in selectedArticle ? selectedArticle : undefined;
  const chooseLabel = type === 'credit' ? 'Выберите кредит' : type === 'deposit' ? 'Выберите депозит' : 'Выберите статью';
  const portion = parseAmountToKopeyks(interest || '0');
  const payment = parseAmountToKopeyks(amount);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [isArticleOpen, setIsArticleOpen] = useState(false);
  const [error, setError] = useState('');

  const [confirmStop, setConfirmStop] = useState(false);
  const stopping = repeats(editing?.recurrence) && !repeats(recurrence);
  const handleSave = (confirmed = false) => {
    if (stopping && !confirmed) return setConfirmStop(true);
    if (saving.current) return;
    if (!isFact && !plan) return setError('Выберите существующий финансовый план');
    if (!selectedArticle) return setError(selectedId ? 'Выберите статью подходящего типа' : chooseLabel);
    const kopecks = parseAmountToKopeyks(amount);
    if (!validAmount || kopecks === null || kopecks <= 0) {
      setError('');
      setAmountError('Введите сумму больше нуля с точностью до копеек');
      return;
    }
    const day = parseDate(date);
    if (!day) return setError('Выберите дату операции');

    if (kind.action === 'pay' && (!validInterest || portion === null || portion < 0 || portion > kopecks)) {
      return setError('Укажите проценты от нуля до общей суммы платежа');
    }
    const loanRate = parseRate(rate || terms?.rate || '0');
    if (kind.action === 'get' && loanRate === null) return setError('Проверьте процентную ставку');
    if (kind.action === 'get' && !repeats(recurrence) && due && due < localDateKey(day)) return setError('Дата погашения раньше получения');
    saving.current = true;
    setBusy(true);
    let problem: string | null;
    try {
      const fields = {
        ...kind, ...(isFact ? {} : { recurrence, notifications }), articleId: selectedId, amount: formatKopecks(kopecks), date: localDateKey(day), comment,
        ...(kind.action === 'pay' ? { interestKopecks: portion ?? 0 } : {}),
        ...(kind.action === 'get' ? { rate: loanRate ?? undefined, repaymentDate: repeats(recurrence) ? undefined : due || undefined } : {}),
      };
      const data: ActualOperation | PlannedOperation = isFact
        ? { ...fields, isFact: true, accountId: editing?.accountId, ...(scheduleEdit ? { recurrence } : {}) }
        : { ...fields, isFact: false, planId };
      if (scheduleEdit && editing && data.isFact) problem = updateSchedule(editing.id, data);
      else problem = editing ? updateOperation(editing.id, data) : addOperation(data);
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
                      {scheduleEdit ? 'Изменить расписание' : editing ? 'Редактировать операцию' : 'Добавить операцию'}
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
                        {selectedArticle?.name ?? chooseLabel}
                      </Text>
                      <Image source={iconChevronDown} style={styles.chevronIcon} resizeMode="contain" />
                    </Pressable>
                  </View>
                  {!articleOptions.length && (
                    <Pressable onPress={createCategory}>
                      <Text style={styles.link}>{type === 'credit' ? 'Добавьте кредит' : type === 'deposit' ? 'Добавьте депозит' : 'Создайте категорию'}</Text>
                    </Pressable>
                  )}

                  <Text style={styles.inputLabel}>Тип операции</Text>
                  <View style={styles.toggleContainer}>
                    {(['income', 'expense', 'credit', 'deposit'] as const).map(kind => (
                      <Pressable key={kind} accessibilityRole="radio" accessibilityState={{ checked: type === kind }}
                        style={[styles.toggleButton, type === kind && styles.toggleButtonActive]}
                        onPress={() => {
                          if (type !== kind) {
                            setType(kind);
                            setValidInterest(true);
                            setInterest('');
                            setDue('');
                            setRate('');
                            setLoanType('get');
                            setActionType('deposit');
                            setSelectedId('');
                            setError('');
                          }
                        }}>
                        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.toggleText, { fontSize: 13 }, type === kind && styles.toggleTextActive]}>
                          {articleLabels[kind]}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  {type === 'credit' && (
                    <LoanActions loanType={loanType} setLoanType={action => {
                      if (action === loanType) return;
                      setValidInterest(true);
                      setLoanType(action); setError(''); setInterest(''); setRate(''); setDue('');
                    }} />
                  )}
                  {type === 'deposit' && (
                    <DepositActions actionType={actionType} setActionType={action => { setActionType(action); setError(''); }} />
                  )}
                  {terms && (
                    <Text style={styles.inputLabel}>
                      {terms.type === 'credit' ? 'Текущий долг' : 'На депозите'} · {formatAccountBalance(balances.get(terms.id) ?? 0)}
                      {' · '}{terms.rate}%
                    </Text>
                  )}
                  <Text style={styles.inputLabel}>Вид операции</Text>
                  <View style={styles.toggleContainer}>
                    <Pressable
                      style={[
                        styles.toggleButton,
                        isFact && styles.toggleButtonActive,
                      ]}
                      disabled={fixed}
                      onPress={() => { setIsFact(true); setRecurrence({ frequency: 'none', custom: false, interval: 1 }); setRegularityPicker(null); setError(''); }}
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

                  {kind.action === 'get' && (
                    <>
                      <Text style={styles.inputLabel}>Ставка, %</Text>
                      <TextInput style={styles.input} value={rate} onChangeText={setRate}
                        keyboardType="decimal-pad" placeholder={terms?.rate ?? 'Ставка по кредиту'} />
                      {!repeats(recurrence) && (
                        <>
                          <Text style={styles.inputLabel}>Дата погашения</Text>
                          <Pressable style={styles.dateInput} onPress={() => setDueOpen(true)}>
                            <Text style={styles.dateText}>{due ? displayDate(due) : 'Выберите дату'}</Text>
                            <Image source={iconCalendarSmall} style={styles.smallIcon} />
                          </Pressable>
                          {!!due && <Pressable onPress={() => setDue('')}><Text style={styles.link}>Очистить дату</Text></Pressable>}
                        </>
                      )}
                    </>
                  )}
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

                  {!isFact && !posted && (
                    <>
                      <Text style={styles.inputLabel}>
                        Регулярность
                      </Text>

                      <Pressable
                        style={styles.dropdownInput}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: regularityPicker === 'list' }}
                        onPress={() => setRegularityPicker(regularityPicker === 'list' ? null : 'list')}
                      >
                        <Text style={[styles.inputText, { flexShrink: 1 }]} numberOfLines={1}>
                          {recurrenceLabel(recurrence, date)}
                        </Text>

                        <Image
                          source={iconChevronDown}
                          style={styles.chevronIcon}
                          resizeMode="contain"
                        />
                      </Pressable>

                      {regularityPicker === 'list' && (
                        <View style={styles.dropdownList}>
                          {regularityOptions.map(option => (
                            <Pressable
                              key={option}
                              style={styles.dropdownItem}
                              accessibilityRole="button"
                              accessibilityState={{ selected: option === (recurrence.custom ? 'custom' : recurrence.frequency) }}
                              onPress={() => {
                                if (option === 'custom') {
                                  setRegularityPicker('custom');
                                  return;
                                }
                                setRecurrence({ custom: false, frequency: option, interval: 1 });
                                setRegularityPicker(null);
                                setError('');
                              }}
                            >
                              <Text style={styles.inputText}>
                                {option === 'custom' ? 'Настроить самостоятельно' : frequencies[option]}
                              </Text>
                              {option === 'custom' && (
                                <Image source={iconChevronRight} style={styles.chevronIcon} resizeMode="contain" />
                              )}
                            </Pressable>
                          ))}
                        </View>
                      )}
                      {!recurrence.custom && (recurrence.frequency === 'monthly' || recurrence.frequency === 'yearly') && (
                        <Text style={styles.inputLabel}>Если выбранной даты нет в месяце, повторение пропускается.</Text>
                      )}
                      <Text style={styles.inputLabel}>
                        Уведомления
                      </Text>

                      <Pressable style={styles.notificationBox} onPress={() => setIsNotificationVisible(true)}>
                        <Text style={styles.notificationText}>
                          Настроить уведомления
                        </Text>

                        <View style={styles.notificationRight}>
                          <Text style={styles.statusText}>
                            {notifications?.enabled ? displayTime(notifications.time) : 'ВЫКЛ'}
                          </Text>

                          <Image
                            source={iconChevronRight}
                            style={styles.chevronIcon}
                            resizeMode="contain"
                          />
                        </View>
                      </Pressable>

                  {notifications?.enabled && !notificationAvailable && (
                    <Text style={styles.errorText}>Системные напоминания недоступны в этой сборке.</Text>
                  )}
                    </>
                  )}
                  {/* СУММА */}
                  <Text style={styles.inputLabel}>
                    {kind.action === 'pay' ? 'Платеж всего, ₽' : 'Сумма, ₽'}
                  </Text>

                  <MoneyInput
                    style={styles.input}
                    error={amountError}
                    onValidityChange={setValidAmount}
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

                  {kind.action === 'pay' && (
                    <>
                      <Text style={styles.inputLabel}>Из них проценты, ₽</Text>
                      <MoneyInput style={styles.input} value={interest} placeholder="0,00"
                        onValidityChange={setValidInterest}
                        onChangeText={text => { setInterest(text); setError(''); }} />
                      {payment !== null && portion !== null && payment >= portion && (
                        <Text style={styles.inputLabel}>Основной долг · {formatAccountBalance(payment - portion)}</Text>
                      )}
                    </>
                  )}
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
                      onPress={() => handleSave()}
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
        <CalendarModal visible={dueOpen} minimumDate={parseDate(date)} value={parseDate(due) ?? parseDate(date)}
          onClose={() => setDueOpen(false)} onSave={d => setDue(localDateKey(d))} />
        <CalendarModal visible={isCalendarVisible} value={parseDate(date)}
          onClose={() => setIsCalendarVisible(false)}
          onSave={d => {
            const key = localDateKey(d);
            setDate(displayDate(key));
            if (recurrence.custom) setRecurrence({ ...recurrence, startDate: key });
            setError('');
          }} />
        <SelectModal visible={isPlanOpen} title="Выберите план" items={plans}
          selectedKey={planId} getKey={item => item.id} getLabel={item => item.name}
          onSelect={item => { setPlanId(item.id); setError(''); }} onClose={() => setIsPlanOpen(false)} />
        <SelectModal visible={isArticleOpen} title={chooseLabel} items={articleOptions}
          selectedKey={selectedId} getKey={item => item.id}
          getLabel={item => `${item.name} · ${articleLabels[item.type]}`}
          emptyText="Сначала добавьте статью"
          create={{ label: 'Добавить статью', onPress: createCategory }}
          onSelect={item => { if (item.id !== selectedId) setRate(''); setSelectedId(item.id); setError(''); }} onClose={() => setIsArticleOpen(false)} />
        <RecurrenceModal visible={regularityPicker === 'custom'} value={recurrence} startDate={parseDate(date)}
          onClose={() => setRegularityPicker(null)} onSave={rule => {
            setError('');
            setRecurrence(rule);
            if (rule.custom) setDate(displayDate(rule.startDate));
          }} />
        <ConfirmModal visible={confirmStop} title="Отключить повторение?"
          message={scheduleEdit ? 'Ожидаемые события и напоминания будут отменены. Проведенные операции сохранятся.'
            : 'В плане останется одна операция на выбранную дату. Напоминания серии будут отменены.'}
          confirmText="Отключить" onCancel={() => setConfirmStop(false)}
          onConfirm={() => { setConfirmStop(false); handleSave(true); }} />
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
    maxWidth: '96%',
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

  dropdownList: {
    backgroundColor: '#E5F0ED',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#116F63',
    marginBottom: 16,
    overflow: 'hidden',
  },

  dropdownItem: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
