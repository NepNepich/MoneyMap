import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { CalendarModal } from '../components/ui/CalendarModal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { ViewTypeModal } from '../components/ui/ViewTypeModal';
import { SelectModal } from '../components/ui/SelectModal';
import { IconButton } from '../components/ui/IconButton';
import { useOperations } from '../context/OperationsContext';
import { useMenu } from '../context/MenuContext';
import { displayDate, localDateKey, parseDate } from '../utils/schedule';

const back = require('../assets/icon-arrow-left.png');
const chevron = require('../assets/icon-chevron-down.png');

export function SettingsScreen() {
  const router = useRouter();
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/');
  const { openMenu } = useMenu();
  const { preferences, savePreferences, plans, activePlanId, getPlan, selectPlan, resetData } = useOperations();
  const [dialog, setDialog] = useState<'date' | 'view' | 'plan' | 'reset' | null>(null);
  const [error, setError] = useState('');
  const date = preferences.startDate ?? localDateKey(new Date());
  const close = () => setDialog(null);

  function field(key: 'date' | 'view' | 'plan', title: string, value: string) {
    return (
      <View>
        <Text style={styles.label}>{title}</Text>
        <Pressable accessibilityRole="button" style={styles.field}
          onPress={() => { setError(''); setDialog(key); }}>
          <Text style={styles.value}>{value}</Text>
          <Image style={styles.chevron} source={chevron} resizeMode="contain" />
        </Pressable>
      </View>
    );
  }

  return (
    <LinearGradient style={{ flex: 1 }} colors={['#CAEAE1', '#116F63']}>
      <SafeAreaView style={styles.page}>
        <View style={styles.header}>
          <Pressable accessibilityLabel="Назад" accessibilityRole="button" hitSlop={10}
            onPress={goBack}>
            <Image style={styles.icon} source={back} />
          </Pressable>
          <Text style={styles.title}>Настройки</Text>
          <IconButton onPress={openMenu} />
        </View>
        <ScrollView showsVerticalScrollIndicator={false}>
          {field('date', 'Начало учетного периода', displayDate(date))}
          {field('view', 'Вид таблицы', preferences.viewType)}
          {field('plan', 'Финансовый план', getPlan(activePlanId)?.name ?? 'Выберите план')}
          <Text style={styles.note}>Таблица начинается с периода, в который попадает выбранная дата. Даты операций остаются прежними.</Text>
          {!!error && !dialog && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <Pressable accessibilityRole="button" style={styles.button} onPress={goBack}>
            <Text style={styles.value}>Назад</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={styles.reset}
            onPress={() => { setError(''); setDialog('reset'); }}>
            <Text style={styles.resetText}>Сбросить все данные</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
      <ConfirmModal visible={dialog === 'reset'} title="Сбросить все данные?"
        message="С этого устройства будут удалены счета, операции, ваши категории, планы и напоминания MoneyMap. Настройки вернутся к исходным. Отменить удаление нельзя."
        destructive confirmText="Удалить всё" onCancel={close}
        onConfirm={() => { close(); setError(resetData() ?? ''); }} />
      <CalendarModal visible={dialog === 'date'} value={parseDate(date)} onClose={close}
        onSave={day => setError(savePreferences({ startDate: localDateKey(day) }) ?? '')} />
      <ViewTypeModal visible={dialog === 'view'} currentValue={preferences.viewType} onClose={close}
        onSelect={viewType => setError(savePreferences({ viewType }) ?? '')} />
      <SelectModal visible={dialog === 'plan'} title="Финансовый план" items={plans} error={error}
        selectedKey={activePlanId} getKey={plan => plan.id} getLabel={plan => plan.name} onClose={close}
        onSelect={plan => {
          const problem = selectPlan(plan.id);
          if (problem) { setError(problem); return false; }
        }} />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 20, paddingBottom: 16,
    borderBottomWidth: 1, borderColor: 'rgba(17,111,99,0.2)', marginBottom: 24 },
  title: { flex: 1, color: '#116F63', fontSize: 20, fontWeight: '600' },
  label: { color: '#103F38', fontSize: 16, fontWeight: '500', marginBottom: 10 },
  field: { minHeight: 68, padding: 16, borderRadius: 16, backgroundColor: '#FFF', flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, gap: 12 },
  value: { flexShrink: 1, color: '#116F63', fontSize: 20, fontWeight: '500' },
  chevron: { width: 24, height: 24 },
  icon: { width: 24, height: 24, tintColor: '#116F63' },
  note: { color: '#FFF', fontSize: 15, lineHeight: 21 },
  reset: { minHeight: 52, borderRadius: 16, padding: 12, marginBottom: 24,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF3F3' },
  resetText: { color: '#A52B33', fontSize: 16, fontWeight: '600' },
  error: { padding: 12, color: '#BD4E4E', backgroundColor: '#FFF', borderRadius: 8, marginTop: 12 },
  button: { minHeight: 64, borderRadius: 16, marginVertical: 24, padding: 12,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#E5F0ED' },
});
