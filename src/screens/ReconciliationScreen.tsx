import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Image, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { IconButton } from '../components/ui/IconButton';
import { MoneyInput } from '../components/ui/MoneyInput';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { FormModal } from '../components/ui/FormModal';
import { useMenu } from '../context/MenuContext';
import { useAccounts, formatAccountBalance } from '../context/AccountsContext';
import { useOperations } from '../context/OperationsContext';
import { compareBalances, reconciliationRows, staleBalances, type ReconciliationInput } from '../utils/reconciliation';

const iconCard = require('../assets/icon-card.png');
const iconCheck = require('../assets/icon-check.png');

function Difference({ amount, large = false }: { amount: number | null; large?: boolean }) {
  const color = !amount ? '#000000' : amount > 0 ? '#16805B' : '#BD4E4E';
  return (
    <Text numberOfLines={1} adjustsFontSizeToFit style={[large ? styles.totalValue : styles.dataValue, { color }]}>
      {amount === null ? '—' : (amount > 0 ? '+' : '') + formatAccountBalance(amount)}
    </Text>
  );
}

export const ReconciliationScreen: React.FC = () => {
  const { openMenu } = useMenu();
  const router = useRouter();
  const { accounts } = useAccounts();
  const { accountRevision, reconcileAccounts } = useOperations();
  const [revision, setRevision] = useState(accountRevision);
  const [edits, setEdits] = useState(new Map<string, string>());
  const [warnings, setWarnings] = useState(new Set<string>());
  const [pending, setPending] = useState<ReconciliationInput[] | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const saving = useRef(false);

  const input = reconciliationRows(accounts, edits);
  const result = compareBalances(accounts, input);
  const summary = typeof result === 'string' ? null : result;
  const stale = accountRevision !== revision && (edits.size > 0 || !!pending);
  const invalid = accounts.some(a => warnings.has(a.id));
  const disabled = !summary || invalid || summary.difference === null || !summary.count;
  const table = () => router.navigate('/');

  function change(id: string, value: string) {
    if (!edits.size) setRevision(accountRevision);
    setEdits(old => new Map(old).set(id, value));
    setError('');
  }

  function confirm() {
    if (!pending || saving.current) return;
    saving.current = true;
    try {
      const problem = reconcileAccounts(revision, pending);
      if (problem) {
        setError(problem);
        return;
      }
      setEdits(new Map());
      setWarnings(new Set());
      setError('');
      setSuccess(true);
    } catch {
      setError('Не удалось сохранить сверку. Проверьте остатки и повторите попытку.');
    } finally {
      setPending(null);
      saving.current = false;
    }
  }

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>Сверка баланса</Text>
          <IconButton onPress={openMenu} />
        </View>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.accountsList}>
            <View style={styles.totalCard}>
              <Text style={styles.totalLabel}>Общее расхождение</Text>
              <Difference large amount={invalid ? null : summary?.difference ?? null} />
            </View>

            {input.map(({ accountId, actual, expected }, index) => {
              const account = accounts[index];
              const delta = warnings.has(accountId) ? null : summary?.rows[index].delta ?? null;
              return (
                <View key={accountId} style={styles.accountCard}>
                  <View style={styles.accountHeader}>
                    <View style={styles.accountTitleRow}>
                      <Image source={iconCard} style={styles.cardIcon} resizeMode="contain" />
                      <Text style={styles.accountName}>{account.title}</Text>
                    </View>
                  </View>
                  <View style={styles.dataRow}>
                    <Text style={styles.dataLabel}>По данным приложения</Text>
                    <Text style={styles.dataValue}>{formatAccountBalance(expected)}</Text>
                  </View>
                  <View style={styles.dataRow}>
                    <Text style={styles.dataLabel}>Фактически</Text>
                    <View style={styles.factBadge}>
                      <Pressable accessibilityRole="button" accessibilityLabel={'Изменить знак, ' + account.title}
                        onPress={() => change(accountId, actual.startsWith('-') ? actual.slice(1) : '-' + actual)}>
                        <Text style={styles.sign}>±</Text>
                      </Pressable>
                      <View style={{ flex: 1 }}>
                        <MoneyInput allowNegative style={styles.factValue} selectTextOnFocus value={actual}
                          accessibilityLabel={'Фактический остаток, ' + account.title}
                          onValidityChange={valid => setWarnings(old => {
                            if (valid === !old.has(accountId)) return old;
                            const next = new Set(old);
                            if (valid) next.delete(accountId);
                            else next.add(accountId);
                            return next;
                          })}
                          onChangeText={value => change(accountId, value)} />
                      </View>
                      <Text>₽</Text>
                      {delta === 0 && <Image source={iconCheck} style={styles.checkIcon} resizeMode="contain" />}
                    </View>
                  </View>
                  {summary?.rows[index].value === null && <Text style={styles.error}>Введите корректный остаток</Text>}
                  <View style={styles.dataRow}>
                    <Text style={styles.dataLabel}>Разница</Text>
                    <Difference amount={delta} />
                  </View>
                </View>
              );
            })}

            {summary ? (
              <View style={styles.accountCard}>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Расчетная сумма</Text>
                  <Text style={styles.dataValue}>{formatAccountBalance(summary.expectedTotal)}</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Фактическая сумма</Text>
                  <Text style={styles.dataValue}>{invalid || summary.actualTotal === null ? '—' : formatAccountBalance(summary.actualTotal)}</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Общая разница</Text>
                  <Difference amount={invalid ? null : summary.difference} />
                </View>
                {!invalid && summary.difference !== null && (
                  <Text style={styles.dataLabel}>{summary.count ? 'Счетов с расхождением — ' + summary.count : 'Все остатки совпадают'}</Text>
                )}
              </View>
            ) : (
              <View style={styles.accountCard}>
                <Text style={accounts.length ? styles.error : styles.accountName}>
                  {typeof result === 'string' && result}
                </Text>
              </View>
            )}

            {(stale || !!error) && <Text accessibilityRole="alert" style={styles.error}>{stale ? staleBalances : error}</Text>}
            <View style={styles.actions}>
              <View style={styles.topButtons}>
                {stale ? (
                  <Pressable style={styles.secondaryButton} onPress={() => {
                    setPending(null);
                    setRevision(accountRevision);
                    setError('');
                  }}>
                    <Text style={styles.secondaryButtonText}>Остатки проверены</Text>
                  </Pressable>
                ) : (
                  <Pressable accessibilityRole="button" disabled={disabled}
                    style={[styles.primaryButton, disabled && { opacity: 0.5 }]}
                    onPress={() => { setError(''); setPending(input); }}>
                    <Text style={styles.primaryButtonText}>Учесть разницу</Text>
                  </Pressable>
                )}
                <Pressable style={styles.secondaryButton} onPress={table}>
                  <Text style={styles.secondaryButtonText}>Вернуться в таблицу</Text>
                </Pressable>
              </View>
              <Pressable style={styles.cancelButton} onPress={() => router.canGoBack() ? router.back() : table()}>
                <Text style={styles.cancelButtonText}>Отмена</Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
        <ConfirmModal visible={!!pending && !stale} title="Подтверждение сверки"
          message={'Будут созданы корректировки и изменены остатки по счетам. Продолжить?\n\n' +
            (summary?.rows.filter(row => row.delta).map(({ account, delta }) =>
              account.title + '  ' + (delta && delta > 0 ? '+' : '') + formatAccountBalance(delta ?? 0)).join('\n') ?? '')}
          confirmText="Учесть разницу" onCancel={() => setPending(null)} onConfirm={confirm} />
        {success && (
          <FormModal title="Разница учтена" cancelText="Вернуться в таблицу"
            onClose={() => { setSuccess(false); table(); }}>
            <Text>Остатки обновлены. Корректировки сохранены в истории сверки.</Text>
          </FormModal>
        )}
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: '#F6F8FC' // <--- ЦВЕТ ФОНА КАК НА СКРИНШОТЕ
  },
  safeArea: { flex: 1, paddingHorizontal: 24 },
  
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingTop: 20, 
    marginBottom: 16 
  },
  title: { 
    flexShrink: 1,
    fontSize: 32, 
    fontWeight: '500', 
    color: '#000000' 
  },

  totalCard: {
    width: '100%',
    height: 100,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.3)',
    padding: 16,
    marginBottom: 16,
    justifyContent: 'center',
  },
  totalLabel: { 
    fontSize: 12, 
    fontWeight: '400', 
    color: '#000000', 
    marginBottom: 8 
  },
  totalValue: { 
    fontSize: 32, 
    fontWeight: '500', 
    color: '#16805B' 
  },

  accountsList: { 
    flex: 1, 
    marginBottom: 16 
  },

  accountCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.3)',
    padding: 16,
    marginBottom: 12,
  },
  accountHeader: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.1)',
    paddingBottom: 12,
    marginBottom: 12,
  },
  accountTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardIcon: {
    width: 20,
    height: 20,
  },
  accountName: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '500',
    color: '#000000',
  },

  dataRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  dataLabel: {
    flexShrink: 1, marginRight: 6,
    fontSize: 12,
    fontWeight: '400',
    color: 'rgba(0, 0, 0, 0.5)',
  },
  dataValue: {
    flexShrink: 1, textAlign: 'right',
    fontSize: 12,
    fontWeight: '500',
    color: '#000000',
  },

  // Стили для зеленой плашки с фактическим балансом
  factBadge: {
    flex: 1, maxWidth: 225,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(22, 128, 91, 0.1)', // Светло-зеленый фон (10% прозрачности)
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  checkIcon: {
    width: 16,
    height: 16,
  },
  error: { color: '#BD4E4E', fontSize: 14, marginBottom: 10 },
  sign: { color: '#116F63', fontSize: 20, fontWeight: '600', padding: 6 },
  factValue: {
    height: 40, paddingHorizontal: 4, textAlign: 'right', backgroundColor: 'transparent',
    fontSize: 16,
    fontWeight: '500',
    color: '#000000',
  },

   actions: {
    paddingBottom: 24,
    gap: 24,
  },
  topButtons: {
    gap: 12, // <--- ОТСТУП МЕЖДУ ВЕРХНИМИ КНОПКАМИ
  },
  primaryButton: {
    width: '100%',
    height: 51.26,
    backgroundColor: '#116F63',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2D871F',
  },
  primaryButtonText: {
    fontSize: 20,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  secondaryButton: {
    width: '100%',
    height: 51.26,
    backgroundColor: '#E5F0ED',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#116F63',
  },
  secondaryButtonText: {
    fontSize: 20,
    fontWeight: '500',
    color: '#116F63',
  },
  cancelButton: {
    width: '100%',
    height: 51.26,
    backgroundColor: '#E5F0ED',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 20,
    fontWeight: '500',
    color: '#16805B',
  },
});
