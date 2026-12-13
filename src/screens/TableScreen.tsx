
import React, { useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopPanel } from '../components/ui/TopPanel';
import { TableGrid } from '../components/ui/TableGrid';
import { useMenu } from '../context/MenuContext';

import { useOperations } from '../context/OperationsContext';
import { getTableRows } from '../utils/articles';
import { tablePeriods, tableCells, planSummary } from '../utils/table';

export const TableScreen: React.FC = () => {
  const { openMenu } = useMenu();

  // Дата
  const [selectedDate, setSelectedDate] = useState(
    () => new Date()
  );

  // Вид таблицы
  const [viewType, setViewType] = useState<
    'Неделя' | 'Месяц' | 'Квартал' | 'Год'
  >('Месяц');

  // Факт / План
  const [isFact, setIsFact] = useState(true);

  const { activePlanId, articles, operations, schedules } = useOperations();
  const showAdjustments = isFact && operations.some(op => op.type === 'adjustment');
  const rows = useMemo(() => getTableRows(articles, showAdjustments), [articles, showAdjustments]);
  const columns = useMemo(() => tablePeriods(selectedDate, viewType), [selectedDate, viewType]);
  const cells = useMemo(() => tableCells(rows, columns, operations, activePlanId, isFact, schedules),
    [rows, columns, operations, activePlanId, isFact, schedules]);

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['top']}
    >
      <View style={styles.container}>

        <TopPanel
          selectedDate={selectedDate}
          isFact={isFact}
          viewType={viewType}
          forecast={planSummary(rows, cells[0])}
          onMenuPress={openMenu}
          onDateChange={setSelectedDate}
          onViewChange={setViewType}
          onIsFactChange={setIsFact}
        />

        <TableGrid
          rows={rows}
          columns={columns}
          cells={cells}
          viewType={viewType}
          isFact={isFact}
        />

      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  container: {
    flex: 1,
  },
});
