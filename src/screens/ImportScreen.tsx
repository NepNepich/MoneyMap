import React, { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Image, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { IconButton } from '../components/ui/IconButton';
import { useMenu } from '../context/MenuContext';
import { useRouter } from 'expo-router';

import { SelectModal } from '../components/ui/SelectModal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { FormModal } from '../components/ui/FormModal';
import { useOperations } from '../context/OperationsContext';
import { checkImport, FileProblem, parseStatement, source, type Mapped } from '../utils/statement';
import { pickStatement } from '../utils/transferFiles';
import { displayDate } from '../utils/schedule';
const iconUpload = require('../assets/icon-import.png');
const iconChevronDown = require('../assets/icon-chevron-down.png');
const iconArrowLeft = require('../assets/icon-arrow-left.png');

export const ImportScreen: React.FC = () => {
  const { openMenu } = useMenu();
  const router = useRouter();
  const { accounts, articles, operations, accountRevision, importOperations } = useOperations();
  const [bank, setBank] = useState(source);
  const [bankOpen, setBankOpen] = useState(false);
  const [filename, setFilename] = useState('');
  const [rows, setRows] = useState<Mapped[]>([]);
  const [chosen, setChosen] = useState(new Set<number>());
  const [accountGroup, setAccountGroup] = useState<Mapped | null>(null);
  const [category, setCategory] = useState<Mapped | null>(null);
  const [error, setError] = useState('');
  const [report, setReport] = useState('');
  const [pending, setPending] = useState<{ revision: number; items: Mapped[] } | null>(null);
  const [busy, setBusy] = useState('');
  const lock = useRef(false);
  const checked = useMemo(() => checkImport(rows, accounts, articles, operations), [rows, accounts, articles, operations]);
  const names = new Map(accounts.map(a => [a.id, a.title]));
  const labels = new Map(articles.map(a => [a.id, a.name]));
  const selected = checked.filter(item => chosen.has(item.row.line) && !item.blocked);
  const ready = checked.filter(item => !item.blocked && !item.possible);
  const errors = checked.filter(item => item.error).length;
  const duplicates = checked.filter(item => !item.error && item.duplicate).length;
  const reset = () => { setRows([]); setChosen(new Set()); setFilename(''); setError(''); };
  async function pick() {
    if (lock.current) return;
    lock.current = true;
    setError('');
    setBusy('Выбор файла…');
    try {
      const file = await pickStatement();
      if (!file) return;
      setBusy('Чтение выписки…');
      await new Promise(resolve => setTimeout(resolve, 32));
      const parsed = parseStatement(bank.id, file.name, file.bytes);
      const mapped = parsed.map(row => ({
        ...row, accountId: '',
        articleId: articles.find(a => a.type === row.type && a.name === row.category)?.id ?? '',
      }));
      setRows(mapped);
      setFilename(file.name);
      setChosen(new Set());
    } catch (e) {
      setError(e instanceof FileProblem ? e.message : 'Не удалось прочитать файл. Проверьте доступ и формат CSV');
    } finally {
      lock.current = false;
      setBusy('');
    }
  }

  function prepare() {
    if (!selected.length || lock.current) return;
    setError('');
    setPending({ revision: accountRevision, items: selected.map(item => ({ ...item.row, reviewed: item.possible })) });
  }
  async function confirm() {
    if (!pending || lock.current) return;
    lock.current = true;
    setBusy('Сохранение…');
    setPending(null);
    try {
      await new Promise(resolve => setTimeout(resolve, 32));
      const problem = importOperations(pending.revision, pending.items);
      if (problem) { setError(problem); return; }
      const count = pending.items.length;
      setReport(['Найдено операций — ' + rows.length, 'Импортировано — ' + count,
        'Пропущено дубликатов — ' + duplicates, 'Ошибок — ' + errors,
        'Осталось без импорта — ' + (rows.length - duplicates - errors - count)].join('\n'));
      reset();
    } catch {
      setError('Не удалось сохранить операции. Проверьте данные и повторите попытку');
    } finally {
      lock.current = false;
      setBusy('');
    }
  }
  const assignCategory = (id: string, all = false) => {
    setRows(old => old.map(row => (all ? row.type === category?.type && !row.articleId : row.line === category?.line)
      ? { ...row, articleId: id } : row));
    setCategory(null);
    setError('');
  };
  return (
    <LinearGradient colors={['#CAEAE1', '#116F63']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Pressable disabled={!!busy} style={styles.backButton} onPress={() => rows.length ? reset() : router.back()}>
              <Image source={iconArrowLeft} style={styles.backIcon} resizeMode="contain" />
            </Pressable>
            <Text style={styles.title}>{rows.length ? 'Предпросмотр' : 'Импорт из банка'}</Text>
          </View>
          <IconButton onPress={openMenu} />
        </View>
        <View style={styles.divider} />
        <FlatList data={checked} keyExtractor={item => String(item.row.line)}
          initialNumToRender={8} windowSize={5} showsVerticalScrollIndicator={false}
          ListHeaderComponent={rows.length ? (
            <View style={styles.card}>
              <Text style={styles.label} numberOfLines={2}>{filename}</Text>
              <Text>Найдено {rows.length} · Готово {ready.length} · Ошибок {errors}</Text>
              <Text>Дубликатов {duplicates} · Возможных совпадений {checked.filter(i => i.possible && !i.error).length}</Text>
              <Text style={styles.note}>Счет назначается всем строкам с одной меткой счета. Проверьте назначения перед импортом.</Text>
              <Pressable onPress={() => setChosen(new Set(ready.map(i => i.row.line)))}>
                <Text style={styles.link}>Выбрать все готовые</Text>
              </Pressable>
              <Pressable onPress={() => setChosen(new Set())}><Text style={styles.link}>Снять выделение</Text></Pressable>
            </View>
          ) : (
            <>
              <Text style={styles.sectionTitle}>Банк или формат</Text>
              <Pressable style={styles.bankSelector} onPress={() => setBankOpen(true)}>
                <Text style={styles.bankText}>{bank.name}</Text>
                <Image source={iconChevronDown} style={styles.chevronIcon} />
              </Pressable>
              <Text style={styles.sectionTitle}>Банковская выписка</Text>
              <Pressable style={styles.uploadArea} disabled={!!busy} onPress={pick}>
                <Image source={iconUpload} style={styles.uploadIcon} resizeMode="contain" />
                <Text style={styles.uploadText}>Выберите файл выписки</Text>
                <Text style={styles.uploadSubtext}>CSV · UTF-8 · до 2 МБ и 5 000 строк</Text>
              </Pressable>
              <View style={styles.card}>
                <Text style={styles.label}>Заголовки CSV</Text>
                <Text selectable>Дата;Сумма;Тип;Валюта;Описание</Text>
                <Text style={styles.note}>Дата в формате ДД.ММ.ГГГГ или ГГГГ-ММ-ДД. Тип — Доход или Расход. Валюта — RUB. Допустимы разделители «;», запятая и табуляция.</Text>
                <Text style={styles.note}>Дополнительно — ID, Источник, Счет и Категория. ID должен быть уникален для источника. Указывайте одну и ту же метку источника при повторной загрузке. Для разных счетов задайте разные метки в столбце «Счет».</Text>
              </View>
            </>
          )}
          renderItem={({ item }) => {
            const { row, possible, blocked, error: issue, duplicate } = item;
            const active = !blocked && chosen.has(row.line);
            const toggle = () => setChosen(old => {
              const next = new Set(old);
              if (active) next.delete(row.line);
              else next.add(row.line);
              return next;
            });
            return (
              <View style={styles.card}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: active, disabled: !!blocked }}
                  disabled={!!blocked} onPress={toggle}>
                  <Text style={styles.label}>{active ? '☑' : '☐'}  №{row.line} · {issue ? row.date : displayDate(row.date)}</Text>
                  {!!row.namespace && <Text>{row.namespace}</Text>}
                  <Text>{row.description || 'Без описания'}</Text>
                  <Text style={styles.label}>{row.type === 'expense' ? 'Расход' : row.type === 'income' ? 'Доход' : 'Другой тип'} · {row.amount} {row.currency}</Text>
                  <Text style={blocked || possible ? styles.alert : styles.link}>{blocked || (possible ? 'Возможный дубликат · проверьте вручную' : 'Готова к импорту')}</Text>
                </Pressable>
                {!issue && !duplicate && <>
                  <Pressable onPress={() => setAccountGroup(row)}>
                    <Text style={styles.link}>Счет {row.account} → {names.get(row.accountId) ?? 'Выбрать'}</Text>
                  </Pressable>
                  <Pressable onPress={() => setCategory(row)}>
                    <Text style={styles.link}>Категория → {labels.get(row.articleId) ?? 'Выбрать'}</Text>
                  </Pressable>
                </>}
              </View>
            );
          }} />
        {!!error && <Text accessibilityRole="alert" style={[styles.card, styles.alert]}>{error}</Text>}
        {!!busy && <Text style={styles.uploadText}>{busy}</Text>}
        {!!rows.length && !busy && <>
          <Pressable disabled={!selected.length} style={[styles.importButton, !selected.length && { opacity: 0.6 }]} onPress={prepare}>
            <Text style={styles.importButtonText}>Импортировать · {selected.length}</Text>
          </Pressable>
          <Pressable onPress={reset}><Text style={styles.cancel}>Отмена</Text></Pressable>
        </>}
        <SelectModal visible={bankOpen} title="Банк или формат" items={[source]} selectedKey={bank.id}
          getKey={b => b.id} getLabel={b => b.name} onSelect={setBank} onClose={() => setBankOpen(false)} />
        <SelectModal visible={accountGroup !== null} title="Счет для группы операций" items={accounts}
          getKey={a => a.id} getLabel={a => a.title} onClose={() => setAccountGroup(null)}
          create={{ label: 'Добавить счет', onPress: () => router.push('/add-account') }}
          onSelect={a => {
            const affected = rows.filter(r => r.account === accountGroup?.account && r.namespace === accountGroup.namespace);
            const lines = new Set(affected.map(r => r.line));
            setRows(old => old.map(r => lines.has(r.line) ? { ...r, accountId: a.id } : r));
            setChosen(old => new Set([...old].filter(line => !lines.has(line))));
            setError('');
          }} />
        <SelectModal visible={!!category} title="Выберите категорию" items={articles.filter(a => a.type === category?.type)}
          selectedKey={category?.articleId} getKey={a => a.id} getLabel={a => a.name}
          create={{ label: 'Добавить статью', onPress: () => router.push({ pathname: '/add-category', params: { category: category?.type ?? '' } }) }}
          footer={category?.articleId ? <Pressable onPress={() => assignCategory(category.articleId, true)}>
            <Text style={styles.link}>Применить выбранную статью к остальным без категории этого типа</Text>
          </Pressable> : null}
          onSelect={a => assignCategory(a.id)} onClose={() => setCategory(null)} />
        <ConfirmModal visible={!!pending} title="Подтверждение импорта" confirmText="Импортировать"
          message={'Будут добавлены фактические операции и изменены остатки счетов. Выбрано — ' + selected.length +
            (selected.some(i => i.possible) ? '\nВключены возможные дубликаты. Подтвердите, что это разные операции.' : '')}
          onCancel={() => setPending(null)} onConfirm={confirm} />
        {!!report && <FormModal title="Импорт завершен" cancelText="Вернуться в таблицу"
          onClose={() => { setReport(''); router.navigate('/'); }}><Text>{report}</Text></FormModal>}
      </SafeAreaView>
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

  uploadArea: {
    width: '100%',
    height: 153, 
    backgroundColor: 'rgba(17, 111, 99, 0.6)', 
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  uploadIcon: { width: 30, height: 30, marginBottom: 12 },
  uploadText: { fontSize: 20, fontWeight: '500', color: '#FFFFFF', marginBottom: 4 },
  uploadSubtext: { fontSize: 14, fontWeight: '400', color: 'rgba(255, 255, 255, 0.8)' },

  bankSelector: {
    width: '100%',
    height: 68, 
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 12, // Отступ для списка
  },
  bankText: { fontSize: 20, fontWeight: '500', color: '#116F63' },
  chevronIcon: { width: 24, height: 24 },

  card: { padding: 14, marginBottom: 12, borderRadius: 16, backgroundColor: '#FFFFFF', gap: 5 },
  note: { color: '#414A48', lineHeight: 20 },
  label: { fontSize: 16, fontWeight: '600', color: '#116F63', paddingVertical: 4 },
  link: { fontSize: 15, fontWeight: '500', color: '#116F63', paddingVertical: 8 },
  alert: { color: '#BD4E4E', paddingVertical: 8 },
  cancel: { color: '#FFF', fontSize: 16, padding: 12, textAlign: 'center' },
  importButton: {
    width: '100%',
    height: 58,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  importButtonText: { fontSize: 20, fontWeight: '600', color: '#116F63' },
});
