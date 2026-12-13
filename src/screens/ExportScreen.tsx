import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Image, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { IconButton } from '../components/ui/IconButton';
import { useMenu } from '../context/MenuContext';
import { useOperations } from '../context/OperationsContext';
import { datasets, exportData, type Dataset, type Format } from '../utils/dataExport';
import { canShare, saveExport } from '../utils/transferFiles';
import { FileProblem } from '../utils/statement';
import { SelectModal } from '../components/ui/SelectModal';
import { useRouter } from 'expo-router';

const iconArrowLeft = require('../assets/icon-arrow-left.png');
const iconCalendar= require('../assets/icon-calendar.png');
const iconChevronDown = require('../assets/icon-chevron-down.png');

const formats: Format[] = ['XLSX', 'CSV'];
const options: Dataset[] = ['facts','table','plan'];

export const ExportScreen: React.FC = () => {
  const { openMenu } = useMenu();
  const router = useRouter();
  const state = useOperations();
  const [year, setYear] = useState(new Date().getFullYear());
  const current = new Date().getFullYear();
  const years = [...new Set([current, ...state.operations.map(op => Number(op.date.slice(0,4))),
    ...Array.from({ length: 151 }, (_, i) => current - 100 + i)])]
    .sort((a, b) => Math.abs(a - current) - Math.abs(b - current));
  const [planId, setPlanId] = useState(state.activePlanId);
  const [kind, setKind] = useState<Dataset>('facts');
  const [format, setFormat] = useState<Format>('XLSX');
  const [dialog, setDialog] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const close = () => setDialog('');
  const open = (id: string) => { setMessage(''); setDialog(id); };
  async function generate(share = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      if (!share) await new Promise(resolve => setTimeout(resolve, 32));
      const data = exportData(state, year, kind, format, planId);
      const result = await saveExport(data, share);
      setMessage(result + '\n' + data.name);
    } catch (e) {
      setMessage(e instanceof FileProblem ? e.message : 'Не удалось создать файл. Проверьте свободное место и доступ к папке');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function dropdown(title: string, value: string, id: string) {
    return (
      <>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Pressable disabled={busy} style={styles.dropdownSelector} onPress={() => open(id)}>
          <Text style={styles.dropdownText} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
          <Image source={iconChevronDown} style={styles.chevronIcon} resizeMode="contain" />
        </Pressable>
      </>
    );
  }
  return (
    <LinearGradient colors={['#CAEAE1', '#116F63']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Pressable style={styles.backButton} onPress={() => router.back()}>
              <Image source={iconArrowLeft} style={styles.backIcon} resizeMode="contain" />
            </Pressable>
            <Text style={styles.title}>Экспорт данных</Text>
          </View>
          <IconButton onPress={openMenu} />
        </View>
        <View style={styles.divider} />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
          <Text style={styles.sectionTitle}>Календарный год</Text>
          <Pressable disabled={busy} style={styles.periodSelector} onPress={() => open('year')}>
            <Text style={styles.periodText}>{year}</Text>
            <Image source={iconCalendar} style={styles.iconSmall} resizeMode="contain" />
          </Pressable>
          {dropdown('Данные для экспорта', datasets[kind], 'data')}
          {kind === 'plan' && dropdown('Финансовый план', state.getPlan(planId)?.name ?? 'Выберите план', 'plan')}
          {dropdown('Формат файла', format, 'format')}
          <Text style={styles.hint}>{format === 'CSV' ? 'UTF-8 · разделитель «;» · даты ГГГГ-ММ-ДД'
            : kind === 'plan' ? 'Операции выбранного плана с учетом повторений'
            : kind === 'facts' ? 'Операции, финансовая таблица и итоги года' : 'Помесячная таблица и итоги года'}</Text>
          <Pressable disabled={busy} style={styles.exportButton} onPress={() => generate()}>
            <Text style={styles.exportButtonText}>{busy ? 'Подготовка файла…' : 'Экспортировать'}</Text>
          </Pressable>
          {canShare && <Pressable disabled={busy} style={styles.exportButton} onPress={() => generate(true)}>
            <Text style={styles.exportButtonText}>Поделиться</Text>
          </Pressable>}
          {!!message && <Text accessibilityRole="alert" style={styles.hint}>{message}</Text>}
        </ScrollView>
      </SafeAreaView>
      <SelectModal visible={dialog === 'year'} title="Календарный год" items={years} selectedKey={String(year)}
        getKey={String} getLabel={String} onSelect={setYear} onClose={close} />
      <SelectModal visible={dialog === 'data'} title="Данные для экспорта" items={options} selectedKey={kind}
        getKey={k => k} getLabel={k => datasets[k]} onSelect={setKind} onClose={close} />
      <SelectModal visible={dialog === 'format'} title="Формат файла" items={formats} selectedKey={format}
        getKey={f => f} getLabel={f => f} onSelect={setFormat} onClose={close} />
      <SelectModal visible={dialog === 'plan'} title="Финансовый план" items={state.plans} selectedKey={planId}
        getKey={p => p.id} getLabel={p => p.name} onSelect={p => setPlanId(p.id)} onClose={close} />
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, paddingHorizontal: 24 },
  
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 20, marginBottom: 16 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backButton: { width: 24, height: 24, justifyContent: 'center', alignItems: 'center' },
  backIcon: { width: 24, height: 24, tintColor: '#116F63' },
  title: { fontSize: 20, fontWeight: '600', color: '#116F63' },
  
  divider: { height: 1, backgroundColor: 'rgba(17, 111, 99, 0.2)', marginBottom: 24 },
  
  sectionTitle: { fontSize: 16, fontWeight: '500', color: '#116F63', marginBottom: 12 },

  periodSelector: {
    width: '100%',
    height: 68,
    backgroundColor: 'rgba(17, 111, 99, 0.6)',
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  periodText: { fontSize: 20, fontWeight: '500', color: '#FFFFFF' },
  iconSmall: { width: 24, height: 24 },

  dropdownSelector: {
    width: '100%',
    height: 68,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 16, // Уменьшили, так как список будет добавлять отступ
  },
  dropdownText: { flexShrink: 1, fontSize: 20, fontWeight: '500', color: '#116F63' },
  chevronIcon: { width: 24, height: 24 },

  hint: { color: '#FFFFFF', fontSize: 15, marginVertical: 12 },
  exportButton: {
    width: '100%',
    height: 100,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  exportButtonText: { fontSize: 20, fontWeight: '600', color: '#116F63' },
});
