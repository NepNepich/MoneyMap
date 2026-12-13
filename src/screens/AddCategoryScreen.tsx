import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MoneyInput } from '../components/ui/MoneyInput';
import { parseDate } from '../utils/schedule';
import { AppTextField } from '../components/ui/AppTextField';
import { AppDateField } from '../components/ui/AppDateField';
import { TabButton } from '../components/ui/TabButton';
import { AppButton } from '../components/ui/AppButton';
import { IconButton } from '../components/ui/IconButton';
import { CalendarModal } from '../components/ui/CalendarModal'; // Импорт календаря
import { useMenu } from '../context/MenuContext';
import { colors } from '../theme/tokens';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useOperations } from '../context/OperationsContext';
import { articleLabels, parseArticle } from '../utils/articles';
import { formatKopecks } from '../utils/money';

const iconCategory = require('../assets/icon-category.png');
const iconDeposit = require('../assets/icon-deposit.png');
const iconCredit = require('../assets/icon-credit.png');

type TabType = 'category' | 'deposit' | 'credit';

export const AddCategoryScreen: React.FC = () => {
  const { openMenu } = useMenu();
  const router = useRouter();
  const { articleId, category: initialCategory } = useLocalSearchParams<{
    articleId?: string;
    category?: string;
  }>();
  const { getArticle, saveArticle } = useOperations();
  const editing = articleId !== undefined;
  const article = editing ? getArticle(articleId) : undefined;
  const terms = article && 'initialKopecks' in article ? article : undefined;
  const [activeTab, setActiveTab] = useState<TabType>(terms?.type ??
    (initialCategory === 'credit' || initialCategory === 'deposit' ? initialCategory : 'category'));
  const [category, setCategory] = useState<'income' | 'expense'>(
    (article?.type ?? initialCategory) === 'expense' ? 'expense' : 'income'
  );
  const [name, setName] = useState(article?.name ?? '');
  const [amount, setAmount] = useState(terms ? formatKopecks(terms.initialKopecks).replace('.', ',') : '');
  const [percent, setPercent] = useState(terms?.rate ?? '');
  const [date, setDate] = useState(article?.type === 'credit' ? article.date ?? '' : '');
  const [isCalendarVisible, setIsCalendarVisible] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const [validAmount, setValidAmount] = useState(true);

  const handleCancel = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const selectTab = (tab: TabType) => {
    if (editing || activeTab === tab) return;
    setActiveTab(tab);
    setValidAmount(true);
    setError('');
    setAmount('');
    setPercent('');
    setDate('');
  };

  const handleSave = () => {
    if (saving.current || (editing && !article)) return;
    if (!validAmount) return setError('Проверьте начальную сумму');
    const data = parseArticle({
      type: activeTab === 'category' ? category : activeTab,
      name, amount, percent, date,
    });
    if (typeof data === 'string') {
      setError(data);
      return;
    }
    saving.current = true;
    try {
      const problem = saveArticle(data, articleId);
      if (problem) {
        setError(problem);
        saving.current = false;
        return;
      }
    } catch {
      setError('Не удалось сохранить статью. Попробуйте еще раз');
      saving.current = false;
      return;
    }
    handleCancel();
  };

  // Открытие календаря
  const handleDatePress = () => {
    setIsCalendarVisible(true);
  };

  // Сохранение выбранной даты из календаря
  const handleSaveDate = (selectedDate: Date) => {
    const formattedDate = `${selectedDate.getDate().toString().padStart(2, '0')}.${(selectedDate.getMonth() + 1).toString().padStart(2, '0')}.${selectedDate.getFullYear()}`;
    setDate(formattedDate);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>

        {/* Шапка */}
        <View style={styles.header}>
          <Text style={styles.screenTitle} numberOfLines={1} adjustsFontSizeToFit>{editing ? 'Изменить статью' : 'Добавить статью'}</Text>
          <IconButton onPress={openMenu} />
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

          {/* Блок вкладок */}
          {editing ? (
            <Text style={styles.kind}>{article ? articleLabels[article.type] : 'Статья не найдена'}</Text>
          ) : (
            <View style={styles.tabsRow}>
              <TabButton
                iconSource={iconCategory}
                label="Категория"
                isSelected={activeTab === 'category'}
                onPress={() => selectTab('category')}
              />
              <TabButton
                iconSource={iconDeposit}
                label="Депозит"
                isSelected={activeTab === 'deposit'}
                onPress={() => selectTab('deposit')}
              />
              <TabButton
                iconSource={iconCredit}
                label="Кредит"
                isSelected={activeTab === 'credit'}
                onPress={() => selectTab('credit')}
              />
            </View>
          )}

          {/* УСЛОВНЫЙ РЕНДЕРИНГ ПОЛЕЙ */}

          {activeTab === 'category' && (
            <>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Название категории</Text>
                <AppTextField placeholder="Введите название" value={name} onChangeText={setName} />
              </View>
              {!editing && (
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Тип</Text>
                  <View style={styles.choices}>
                    {(['income', 'expense'] as const).map(kind => (
                      <Pressable
                        key={kind}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: category === kind }}
                        style={[styles.cancelButton, styles.choice, category === kind && styles.selected]}
                        onPress={() => { setCategory(kind); setError(''); }}
                      >
                        <Text style={styles.kind}>{articleLabels[kind]}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </>
          )}

          {activeTab === 'deposit' && (
            <>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Название депозита</Text>
                <AppTextField placeholder="Введите название" value={name} onChangeText={setName} />
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Начальная сумма</Text>
                <MoneyInput placeholder="Введите сумму" keyboardType="decimal-pad" value={amount}
                  onValidityChange={setValidAmount} onChangeText={text => { setAmount(text); setError(''); }} />
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Ставка, %</Text>
                <AppTextField placeholder="Введите процент дохода" keyboardType="decimal-pad" value={percent} onChangeText={setPercent} />
              </View>
            </>
          )}

          {activeTab === 'credit' && (
            <>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Название кредита</Text>
                <AppTextField placeholder="Введите название" value={name} onChangeText={setName} />
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Начальный долг</Text>
                <MoneyInput placeholder="Введите сумму долга" keyboardType="decimal-pad" value={amount}
                  onValidityChange={setValidAmount} onChangeText={text => { setAmount(text); setError(''); }} />
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Ставка, %</Text>
                <AppTextField placeholder="Введите процент кредита" keyboardType="decimal-pad" value={percent} onChangeText={setPercent} />
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Дата получения</Text>
                <AppDateField
                  value={date}
                  placeholder="Выберите дату"
                  onPress={handleDatePress}
                />
                {date !== '' && (
                  <Pressable onPress={() => setDate('')}>
                    <Text style={styles.kind}>Очистить дату</Text>
                  </Pressable>
                )}
              </View>
            </>
          )}

          {error !== '' && <Text style={styles.error}>{error}</Text>}
          {/* Кнопки */}
          <View style={styles.actions}>
            <AppButton
              title="СОХРАНИТЬ"
              disabled={editing && !article}
              onPress={handleSave}
              textStyle={{ fontSize: 36, fontWeight: '700', textTransform: 'uppercase' }}
            />
            <Pressable
              style={({ pressed }) => [styles.cancelButton, pressed && { opacity: 0.8 }]}
              onPress={handleCancel}
            >
              <Text style={styles.cancelButtonText}>Отмена</Text>
            </Pressable>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>

      {/* Модальное окно календаря */}
      <CalendarModal
        value={parseDate(date)}
        visible={isCalendarVisible}
        onClose={() => setIsCalendarVisible(false)}
        onSave={handleSaveDate}
      />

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
    paddingHorizontal: 24,
    paddingTop: 35,
    marginBottom: 20,
  },
  choices: { flexDirection: 'row', gap: 12 },
  choice: { flex: 1, borderWidth: 2, borderColor: 'transparent' },
  selected: { borderColor: colors.primary },
  kind: { fontSize: 20, color: colors.primary, marginVertical: 8 },
  error: { color: '#BD4E4E', fontSize: 16 },
  screenTitle: { flexShrink: 1, fontSize: 28, color: colors.text, fontWeight: '400' },
  scrollContent: {
    paddingHorizontal: 24,
    paddingBottom: 40,
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  tabsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 32,
    color: '#000000',
    fontWeight: '300',
    marginBottom: 8,
  },
  actions: {
    marginTop: 'auto',
    gap: 16,
    paddingTop: 40,
  },
  cancelButton: {
    width: '100%',
    height: 56,
    backgroundColor: '#E5F0ED',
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
