
import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { AppButton } from '../components/ui/AppButton';
import { IconButton } from '../components/ui/IconButton';
import { AddOperationModal } from '../components/ui/AddOperationModal';

import { useMenu } from '../context/MenuContext';
import { colors } from '../theme/tokens';

const cardImg = require('../assets/card.png');
const barsImg = require('../assets/bars.png');

const mainButtons = [
  { id: 'add-article', label: 'Добавить статью' },
  { id: 'add-operation', label: 'Добавить операцию' },
  { id: 'table', label: 'Таблица' },
];

export const HomeScreen: React.FC = () => {
  const { openMenu } = useMenu();
  const router = useRouter();


  // Состояние модального окна
  const [isAddOperationVisible, setIsAddOperationVisible] =
    useState(false);

  // Действия кнопок
  const actions = {
    'add-article': () => router.push('/add-category'),

    'add-operation': () => {
      setIsAddOperationVisible(true);
    },

    'menu': openMenu,

    'table': () => router.navigate('/'),
  };

  const handleButtonClick = (id: string) => {
    const action = actions[id as keyof typeof actions];

    if (action) {
      action();
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>

        {/* ШАПКА */}
        <View style={styles.header}>
          <Text style={styles.title}>ФинСервис</Text>
          <IconButton onPress={openMenu} />
        </View>

        {/* ЛОГОТИП */}
        <View style={styles.logoWrapper}>
          <View style={styles.logoContainer}>
            <Image
              source={cardImg}
              style={styles.logoCard}
              resizeMode="contain"
            />

            <Image
              source={barsImg}
              style={styles.logoBars}
              resizeMode="contain"
            />
          </View>
        </View>

        {/* ОСНОВНЫЕ КНОПКИ */}
        <View style={styles.buttonsGroup}>
          {mainButtons.map((item) => (
            <AppButton
              key={item.id}
              title={item.label}
              onPress={() => handleButtonClick(item.id)}
            />
          ))}
        </View>

      </ScrollView>

      {/* МОДАЛЬНОЕ ОКНО ДОБАВЛЕНИЯ ОПЕРАЦИИ */}
      <AddOperationModal
        visible={isAddOperationVisible}
        onClose={() => setIsAddOperationVisible(false)}
      />

    </SafeAreaView>
  );
};

// СТИЛИ
const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },

  container: {
    flexGrow: 1,
    paddingBottom: 24,
    paddingHorizontal: 28,
    alignItems: 'center',
  },

  header: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 20,
  },

  title: {
    fontSize: 28,
    color: colors.text,
    fontWeight: '400',
  },

  logoWrapper: {
    marginTop: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },

  logoContainer: {
    width: 161,
    height: 172,
    backgroundColor: colors.primary,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },

  logoCard: {
    width: 111.25,
    height: 83.98,
    position: 'absolute',
    top: 45,
  },

  logoBars: {
    width: 54.69,
    height: 42.66,
    position: 'absolute',
    top: 86.34,
    left: 75.63,
  },

  buttonsGroup: {
    width: '100%',
    marginTop: 44,
    gap: 24,
  },
});
