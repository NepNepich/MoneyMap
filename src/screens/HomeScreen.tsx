
import React, { useState } from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { AppButton } from '../components/ui/AppButton';
import { IconButton } from '../components/ui/IconButton';
import { AddOperationModal } from '../components/ui/AddOperationModal';

import { useMenu } from '../context/MenuContext';
import { colors } from '../theme/tokens';

const cardImg = require('../assets/card.png');
const barsImg = require('../assets/bars.png');

import {
  articles,
  useOperations,
  toIsoDate,
} from '../context/OperationsContext';

const mainButtons = [
  { id: 'add-article', label: 'Добавить статью' },
  { id: 'add-operation', label: 'Добавить операцию' },
  { id: 'menu', label: 'Меню' },
  { id: 'table', label: 'Таблица' },
];

// Временный список статей из таблицы

const articleOptions = articles
  .filter(
    (article) =>
      article.type === 'row' &&
      article.name !== 'Взятие займа'
  )
  .map((article) => article.name);


export const HomeScreen: React.FC = () => {
  const { openMenu } = useMenu();
  const router = useRouter();


  const { addOperation } = useOperations();

  const handleSaveOperation = (data: {
    amount: string;
    comment: string;
    isFact: boolean;
    date: string;
    articleName: string;
    regularity?: string;
  }) => {
    const article = articles.find(
      (item) =>
        item.name === data.articleName &&
        item.type === 'row' &&
        item.name !== 'Взятие займа'
    );

    if (!article) return;

    addOperation({
      articleId: article.id,
      date: toIsoDate(data.date),
      amount: data.amount,
      comment: data.comment,
      isFact: data.isFact,
      regularity: data.regularity,
    });

    console.log('Операция добавлена:', data);
  };


  // Состояние модального окна
  const [isAddOperationVisible, setIsAddOperationVisible] =
    useState(false);

  // Текущая дата
  const today = new Date();
  const currentDate = `${today.getDate()}.${today.getMonth() + 1}.${today.getFullYear()}`;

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
      <View style={styles.container}>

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

      </View>

      {/* МОДАЛЬНОЕ ОКНО ДОБАВЛЕНИЯ ОПЕРАЦИИ */}
      <AddOperationModal
        visible={isAddOperationVisible}
        onClose={() => setIsAddOperationVisible(false)}
        articleName=""
        initialDate={currentDate}
        initialIsFact={true}
        allowArticleSelection={true}
        articleOptions={articleOptions}
        onSave={handleSaveOperation}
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
    flex: 1,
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
