import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MoneyInput } from '../components/ui/MoneyInput';
import { AppTextField } from '../components/ui/AppTextField';
import { AppButton } from '../components/ui/AppButton';
import { IconButton } from '../components/ui/IconButton';
import { useMenu } from '../context/MenuContext';
import { colors } from '../theme/tokens';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAccounts } from '../context/AccountsContext';
import { formatKopecks, parseAmountToKopeyks } from '../utils/money';

export const AddAccountScreen: React.FC = () => {
  const { openMenu } = useMenu();
  const router = useRouter();
  const { accountId } = useLocalSearchParams<{ accountId?: string }>();
  const { accounts, addAccount, updateAccount } = useAccounts();
  const account = accounts.find(({ id }) => id === accountId);
  const editing = accountId !== undefined;
  const [originalBalance] = useState(account?.balanceKopecks);
  const [validAmount, setValidAmount] = useState(true);
  const [accountName, setAccountName] = useState(account?.title ?? '');
  const [subtitle, setSubtitle] = useState(account?.subtitle ?? '');
  const [amount, setAmount] = useState(
    account ? formatKopecks(account.balanceKopecks).replace('.', ',') : ''
  );
  const [error, setError] = useState('');
  const saving = useRef(false);

  const closeForm = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/accounts');
  };

  const handleSave = () => {
    if (saving.current || (editing && !account)) return;

    const title = accountName.trim();
    const balanceKopecks = parseAmountToKopeyks(amount);
    if (!title) {
      setError('Введите название счета');
      return;
    }
    if (!validAmount || balanceKopecks === null || (balanceKopecks < 0 && balanceKopecks !== account?.balanceKopecks)) {
      setError('Введите сумму от 0 с точностью до копеек, например 1250,50');
      return;
    }
    saving.current = true;
    try {
      const problem = account
        ? updateAccount(account.id, { title, subtitle: subtitle.trim(), balanceKopecks }, originalBalance)
        : addAccount(title, balanceKopecks);
      if (problem) {
        setError(problem);
        saving.current = false;
        return;
      }
    } catch {
      saving.current = false;
      setError('Не удалось сохранить счет. Попробуйте еще раз');
      return;
    }
    closeForm();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* KeyboardAvoidingView нужен, чтобы клавиатура не перекрывала поля */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
      >
        {/* Шапка */}
        <View style={styles.header}>
          <Text style={styles.screenTitle} numberOfLines={1} adjustsFontSizeToFit>
            {editing ? 'Изменить счет' : 'Добавить счет'}
          </Text>
          <IconButton onPress={openMenu} />
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

          {/* Поле Название */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Название счета</Text>
            <AppTextField
              placeholder="Введите название"
              value={accountName}
              onChangeText={setAccountName}
            />
          </View>

          {editing && (
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Подпись</Text>
              <AppTextField
                placeholder="Введите подпись"
                value={subtitle}
                onChangeText={setSubtitle}
              />
            </View>
          )}

          {/* Поле Сумма */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Сумма</Text>
            <MoneyInput
              placeholder="Введите сумму"
              keyboardType="decimal-pad"
              value={amount}
              onValidityChange={setValidAmount}
              onChangeText={text => { setAmount(text); setError(''); }}
            />
          </View>
          {(error || (editing && !account)) && (
            <Text style={{ color: '#BD4E4E', fontSize: 14 }}>
              {editing && !account ? 'Счет не найден. Вернитесь к списку счетов' : error}
            </Text>
          )}

          {/* Кнопки внизу */}
          <View style={styles.actions}>
            <AppButton
              title="СОХРАНИТЬ"
              onPress={handleSave}
              disabled={editing && !account}
              // Переопределяем стили текста для AppButton, чтобы он был жирным и большим
              textStyle={{ fontSize: 36, fontWeight: '700', textTransform: 'uppercase' }}
            />

            <Pressable
              style={({ pressed }) => [styles.cancelButton, pressed && { opacity: 0.8 }]}
              onPress={closeForm}
            >
              <Text style={styles.cancelButtonText}>Отмена</Text>
            </Pressable>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24, // Отступы из Figma
    paddingTop: 35,
    marginBottom: 20,
  },
  screenTitle: {
    flexShrink: 1,
    fontSize: 28,
    color: colors.text,
    fontWeight: '400'
  },
  scrollContent: {
    paddingHorizontal: 24, // Отступы контента
    paddingBottom: 40,
    flexGrow: 1, // Чтобы прижать кнопки к низу
    justifyContent: 'space-between',
  },
  inputGroup: {
    marginBottom: 24,
  },
  label: {
    fontSize: 32, // Размер из Figma (для "Название счета" и "Сумма")
    color: '#000000',
    fontWeight: '300', // Light
    marginBottom: 8,
  },
  actions: {
    marginTop: 'auto', // Прижимает кнопки к низу
    gap: 16,
    paddingTop: 40,
  },
  cancelButton: {
    width: '100%',
    height: 56,
    backgroundColor: '#E5F0ED', // Grey_Cancel
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelButtonText: {
    color: '#116F63',
    fontSize: 28,
    fontWeight: '400',
  },
});
