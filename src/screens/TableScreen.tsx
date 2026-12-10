
import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopPanel } from '../components/ui/TopPanel';
import { TableGrid } from '../components/ui/TableGrid';
import { useMenu } from '../context/MenuContext';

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

  // Активный план
  const [selectedPlan, setSelectedPlan] = useState(
    'Основной план'
  );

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
          selectedPlan={selectedPlan}
          onPlanChange={setSelectedPlan}
          onMenuPress={openMenu}
          onDateChange={setSelectedDate}
          onViewChange={setViewType}
          onIsFactChange={setIsFact}
        />

        <TableGrid
          startDate={selectedDate}
          viewType={viewType}
          isFact={isFact}
          planName={selectedPlan}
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
