import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { occurrenceId, repeats } from '../../utils/occurrences';
import { CellHistoryModal, type OperationHistoryItem } from './CellHistoryModal';
import { EditOperationModal } from './EditOperationModal';
import { AddOperationModal } from './AddOperationModal';
import { ArticleDetailsModal } from './ArticleDetailsModal';
import type { TableRow } from '../../utils/articles';
import { signedAmount, currentBalances, actionLabels } from '../../utils/operationTotals';
import { localDateKey, displayDate } from '../../utils/schedule';
import { formatKopecks, parseAmountToKopeyks } from '../../utils/money';

import { useOperations } from '../../context/OperationsContext';
import type { tableCells, tablePeriods, TableView } from '../../utils/table';

const fixedColWidth = 120;
const dataColWidth = 100;

interface TableGridProps {
  rows: TableRow[];
  columns: ReturnType<typeof tablePeriods>;
  cells: ReturnType<typeof tableCells>;
  viewType?: TableView;
  isFact?: boolean;
}


export const TableGrid: React.FC<TableGridProps> = ({
   rows, columns, cells,
   viewType = 'Месяц',
   isFact = true,
  }) => {

  const { articles, accounts, operations, schedules, confirmOccurrence, deleteSchedule, activePlanId, deleteOperation } = useOperations();
  const articleMap = useMemo(() => new Map(articles.map(item => [item.id, item])), [articles]);
  const balances = useMemo(() => currentBalances(articles, operations), [articles, operations]);
  const names = useMemo(() => new Map(accounts.map(item => [item.id, item.title])), [accounts]);
  const planId = isFact ? undefined : activePlanId;
  const today = localDateKey(new Date());

  const [detailId, setDetailId] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ id: string; index: number } | null>(null);
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const row = selected && rows.find(item => item.id === selected.id);
  const article = selected ? articleMap.get(selected.id) : undefined;
  const period = selected && columns[selected.index];
  const cell = selected && cells[selected.index].get(selected.id);
  const schedule = isFact && editId ? schedules.find(item => item.id === editId) : undefined;
  const editing = schedule ?? (editId ? operations.find(op => op.id === editId) : undefined);
  const initialDate = period ? displayDate(period.from <= today && today <= period.to ? today : period.from) : '';
  const closeForm = () => { setAdding(false); setEditId(null); };
  const credit = row?.type === 'credit' || row?.type === 'credits' || row?.type === 'interest';
  const deposit = row?.type === 'deposit' || row?.type === 'deposits';
  const history = useMemo<OperationHistoryItem[]>(() => {
    if (!row) return [];
    const items: OperationHistoryItem[] = [...(cell?.operations ?? [])]
      .sort((a, b) => b.date.localeCompare(a.date)).map(op => ({
        id: op.occurrenceId ?? op.id, sourceId: op.id,
        series: !op.isFact && repeats(op.recurrence),
        date: displayDate(op.date),
        comment: op.type === 'adjustment'
          ? [op.beforeKopecks, op.afterKopecks].map(n => formatKopecks(n).replace('.', ',') + ' ₽').join(' → ')
          : op.comment,
        description: [op.action && actionLabels[op.action],
          op.action === 'get' && op.rate && `Ставка ${op.rate}%`,
          op.repaymentDate && `Погасить до ${displayDate(op.repaymentDate)}`,
          op.action === 'pay' && `Платеж ${op.amount.replace('.', ',')} ₽ · проценты ${formatKopecks(op.interestKopecks ?? 0).replace('.', ',')} ₽`,
          !article && articleMap.get(op.articleId)?.name, op.accountId && names.get(op.accountId),
          op.occurrenceId && (isFact ? 'Проведено' : 'Серия')].filter(Boolean).join(' · '),
        amount: (op.type === 'adjustment' && !op.amount.startsWith('-') ? '+' : '') +
          signedAmount(op, row.type === 'balance', row.type === 'header_expense' || row.type === 'interest').replace('.', ',') + ' ₽',
      }));
    const visible = new Set<string>();
    for (const { series, date } of cell?.expected ?? []) {
      visible.add(series.id);
      items.push({
        id: occurrenceId(series.id, date), sourceId: series.id, expected: date, series: true,
        date: displayDate(date), comment: series.comment,
        description: ['Ожидается', series.action && actionLabels[series.action], articleMap.get(series.articleId)?.name, series.accountId && names.get(series.accountId)].filter(Boolean).join(' · '),
        amount: series.amount.replace('.', ',') + ' ₽',
      });
    }
    // Даже если все события проведены или в периоде нет подходящих дат, правило доступно из статьи.
    if (article) {
      for (const source of isFact ? schedules : operations) {
        if (source.articleId !== article.id || source.planId !== planId ||
            !repeats(source.recurrence) || visible.has(source.id) || items.some(item => item.sourceId === source.id)) continue;
        items.push({ id: source.id, sourceId: source.id, series: true, scheduleOnly: true, date: displayDate(source.date),
          amount: source.amount.replace('.', ',') + ' ₽', description: 'Расписание · начало серии', comment: source.comment });
      }
    }
    return items;
  }, [cell, row, article, articleMap, names, schedules, operations, isFact, planId]);

  // Цвет текста в зависимости от типа и значения
const getValueColor = (val: string, hasFacts: boolean, type: TableRow['type']) => {
  if (val === '—') return '#000000';
  // Если в ячейке есть фактические операции — используем цвета факта
  if (hasFacts) {
    if (type === 'expense' || type === 'header_expense' || type === 'interest') return '#BD4E4E';
    if (type === 'income' || type === 'header') return '#2D871F';
    return '#5063CA';
  }
  // Иначе — серый цвет для плановых операций
  return '#848080';
};

  const grid = useMemo(() => (
      <ScrollView showsVerticalScrollIndicator={false} style={styles.verticalScroll}>
        <View style={styles.tableRow}>

          <View style={[styles.fixedColumn, { width: fixedColWidth }]}>
            <View style={styles.headerCellName}><Text style={styles.headerText}>Статья</Text></View>
            {rows.map((article, index) => {
              let textColor = '#000000';
              if (article.type === 'header') textColor = '#2D871F';
              if (article.type === 'header_expense') textColor = '#BD4E4E';
              if (article.type === 'balance') textColor = '#5063CA';
              if (article.type === 'deposits' || article.type === 'credits') textColor = '#5B6AAD';

              const isEven = index % 2 === 0;

              return (
                <Pressable
                  key={article.id}
                  disabled={!articleMap.has(article.id)}
                  onPress={() => setDetailId(article.id)}
                  style={[styles.cellName, { backgroundColor: isEven ? '#FFFFFF' : '#F3F9F3' }]}>
                  <Text style={[styles.cellNameText, { color: textColor }]} numberOfLines={'initialKopecks' in article ? 1 : 2}>
                    {article.name}
                  </Text>
                  {'initialKopecks' in article && (
                    <Text style={styles.initial} numberOfLines={1} adjustsFontSizeToFit>
                      {isFact ? (article.type === 'credit' ? 'Долг' : 'Итого') : 'Нач.'} {formatKopecks(isFact ? balances.get(article.id) ?? 0 : article.initialKopecks).replace('.', ',')} ₽
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>

          <ScrollView key={viewType + columns[0].from} horizontal showsHorizontalScrollIndicator={true} nestedScrollEnabled={true} style={styles.horizontalScroll}>
            <View>
              <View style={styles.headerRow}>
                {columns.map((col) => {
                  return (
                    <View
                      key={col.from}
                      style={[
                        styles.headerCellDate,
                        { width: dataColWidth },
                        col.isSelected && styles.currentColumnHeader
                      ]}
                    >
                      <Text style={[styles.headerDateText, col.isSelected && { color: '#FFFFFF', fontWeight: '700' }]}>
                        {col.label}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {rows.map((article, index) => {
                const isEven = index % 2 === 0;

                return (
                  <View key={article.id} style={styles.dataRow}>
                    {columns.map((col, colIndex) => {
                      const val = cells[colIndex].get(article.id)?.value ?? '—';
                      const pending = cells[colIndex].get(article.id)?.expected.length;
                      const cell = cells[colIndex].get(article.id);
                      const hasFacts = cell?.operations.some(op => op.isFact) ?? false;

                      // Определяем строку баланса
                      const isBalance = article.type === 'balance';

                      // Находим строку доходов
                      const incomeRow = rows.find(row => row.type === 'header');

                      // Получаем доходы за текущий период
                      const incomeValue = incomeRow
                        ? cells[colIndex].get(incomeRow.id)?.value ?? '0,00'
                        : '0,00';

                      // Переводим значения в копейки
                      const balanceKopecks = isBalance
                        ? parseAmountToKopeyks(val)
                        : null;

                      const incomeKopecks = parseAmountToKopeyks(incomeValue);

                      // Критический баланс:
                      // 1. Баланс нулевой или отрицательный
                      // 2. Баланс положительный, но меньше 10% от доходов
                      const isCriticalBalance =
                        isBalance &&
                        balanceKopecks !== null &&
                        (
                          balanceKopecks <= 0 ||
                          (
                            incomeKopecks !== null &&
                            incomeKopecks > 0 &&
                            balanceKopecks * 10 < incomeKopecks
                          )
                        );

                      // Положительный баланс выше критического порога
                      const isPositiveBalance =
                        isBalance &&
                        balanceKopecks !== null &&
                        balanceKopecks > 0 &&
                        !isCriticalBalance;

                      // Цвет текста
                      const color = isCriticalBalance
                        ? '#E92024'
                        : isPositiveBalance
                          ? '#27ac44'
                          : getValueColor(val, hasFacts, article.type);

                      // Цвет фона
                      const balanceBackground = isCriticalBalance
                        ? '#F9DCD4'
                        : isPositiveBalance
                          ? '#F0F9E1'
                          : undefined;

                      return (
                        <Pressable
                          key={col.from}
                          accessibilityRole="button"
                          accessibilityLabel={`${article.name}, ${col.label.replace('\n', ' ')}, ${val}${pending ? ', ожидается: ' + pending : ''}`}
                          style={[
                            styles.cellValue,
                            {
                              width: dataColWidth,
                              backgroundColor: isEven ? '#FFFFFF' : '#F3F9F3',
                            },
                            col.isSelected && styles.currentColumnCell,
                            balanceBackground && { backgroundColor: balanceBackground },
                          ]}
                          onPress={() => setSelected({ id: article.id, index: colIndex })}
                        >
                          {!!pending && (
                            <Text style={{ position: 'absolute', top: 0, right: 3, color: '#116F63' }}>
                              ◷
                            </Text>
                          )}

                          <Text
                            style={[styles.cellValueText, { color }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                          >
                            {val}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </ScrollView>

  ), [rows, articleMap, balances, cells, columns, viewType, isFact]);

  return (
    <>
      {grid}
      {detailId !== null && (
        <ArticleDetailsModal articleId={detailId} onClose={() => setDetailId(null)} />
      )}
      {row && period && !adding && !editing && (
        <CellHistoryModal
          visible
          onClose={() => setSelected(null)}
          title={row.type === 'balance' ? 'Доходы минус расходы' : row.name}
          dateRange={displayDate(period.from) + ' – ' + displayDate(period.to)}
          total={cell?.value ?? '0,00'}
          history={history}
          onAdd={row.type === 'adjustments' ? undefined : () => setAdding(true)}
          onEditItem={setEditId}
          onConfirmItem={confirmOccurrence}
          onDeleteItem={id => isFact && schedules.some(item => item.id === id)
            ? deleteSchedule(id) : deleteOperation(id, planId)}
        />
      )}
      {adding && (
        <AddOperationModal visible onClose={closeForm} article={article} lockMode
          initialType={credit ? 'credit' : deposit ? 'deposit' : row?.type === 'header_expense' ? 'expense' : undefined}
          initialPayment={row?.type === 'interest'} initialIsFact={isFact} initialDate={initialDate} />
      )}
      {editing && editing.type !== 'adjustment' && (
        <EditOperationModal visible onClose={closeForm} editing={editing}
          scheduleEdit={!!schedule}
          posted={editing.isFact && ('occurrenceId' in editing && !!editing.occurrenceId ||
            schedules.some(item => item.originId === editing.id))} />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  verticalScroll: { flex: 1, backgroundColor: '#FFFFFF' },
  tableRow: { flexDirection: 'row' },
  fixedColumn: { borderRightWidth: 1, borderColor: '#B0B0B0' },
  headerCellName: { height: 50, justifyContent: 'center', alignItems: 'center', borderBottomWidth: 1, borderColor: '#B0B0B0' },
  cellName: { height: 40, justifyContent: 'center', paddingLeft: 8, borderBottomWidth: 1, borderColor: '#B0B0B0' },
  initial: { fontSize: 12, color: '#5B6AAD', paddingRight: 4 },
  cellNameText: { fontSize: 16, fontWeight: '600' },
  horizontalScroll: { flex: 1 },
  headerRow: { flexDirection: 'row', height: 50, borderBottomWidth: 1, borderColor: '#B0B0B0' },
  headerCellDate: { justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderColor: '#B0B0B0' },
  headerText: { fontSize: 20, fontWeight: '600', color: '#000000' },
  headerDateText: { fontSize: 14, fontWeight: '600', textAlign: 'center', color: '#000000', lineHeight: 18 },
  dataRow: { flexDirection: 'row' },
  cellValue: { height: 40, justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#B0B0B0' },
  cellValueText: { fontSize: 16, fontWeight: '600' },

  // Стили для выделения текущего периода
  currentColumnHeader: {
    backgroundColor: '#116F63',
  },
  currentColumnCell: {
    backgroundColor: '#D9F3EC',
    borderRightColor: '#116F63',
  },
});
