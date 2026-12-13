
import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { AccountCard } from '../components/ui/AccountCard';
import { Pagination } from '../components/ui/Pagination';
import { IconButton } from '../components/ui/IconButton';

import { useMenu } from '../context/MenuContext';
import { colors } from '../theme/tokens';

import {
  useAccounts,
  formatAccountBalance,
} from '../context/AccountsContext';

export const AccountsScreen: React.FC = () => {
  const { openMenu } = useMenu();
  const router = useRouter();

  const { accounts, totalBalanceKopecks } = useAccounts();
  const [page, setActiveIndex] = useState(0);
  const activeIndex = Math.max(0, Math.min(page, accounts.length - 1));

  // Реальная ширина карусели
  const [carouselWidth, setCarouselWidth] = useState(0);

  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  // Переход на выбранную карточку
  const scrollToIndex = (index: number) => {
    if (index < 0 || index >= accounts.length) {
      return;
    }

    setActiveIndex(index);

    scrollRef.current?.scrollTo({
      x: carouselWidth * index,
      animated: true,
    });
  };

  // Обновление активной точки при свайпе
  const handleScroll = (
    event: NativeSyntheticEvent<NativeScrollEvent>
  ) => {
    const offsetX = event.nativeEvent.contentOffset.x;

    const pageWidth =
      event.nativeEvent.layoutMeasurement.width ||
      carouselWidth;

    if (pageWidth <= 0) return;

    const index = Math.max(
      0,
      Math.min(
        accounts.length - 1,
        Math.round(offsetX / pageWidth)
      )
    );

    setActiveIndex((previousIndex) =>
      previousIndex === index ? previousIndex : index
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* ШАПКА */}
      <View style={styles.header}>
        <Text style={styles.screenTitle}>Счета</Text>
        <IconButton onPress={openMenu} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ОБЩИЙ БАЛАНС */}
        <View style={styles.balanceBlock}>
          <Text style={styles.balanceLabel}>
            Общий баланс
          </Text>

          <Text style={styles.totalBalance} numberOfLines={1} adjustsFontSizeToFit>
            {formatAccountBalance(totalBalanceKopecks)}
          </Text>
        </View>

        {/* КАРУСЕЛЬ СЧЕТОВ */}
        <View
          style={styles.carouselWrapper}
          onLayout={(event) => {
            const newWidth =
              event.nativeEvent.layout.width;

            if (newWidth <= 0) return;

            if (newWidth !== carouselWidth) {
              setCarouselWidth(newWidth);

              scrollRef.current?.scrollTo({
                x: newWidth * activeIndex,
                animated: false,
              });
            }
          }}
        >
          {accounts.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.balanceLabel}>Добавьте первый счет</Text>
            </View>
          ) : (
            <ScrollView
              ref={scrollRef}
              horizontal
              pagingEnabled
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={handleScroll}
              onMomentumScrollEnd={handleScroll}
            >
              {accounts.map((account) => (
                <View
                  key={account.id}
                  style={{ width: carouselWidth || '100%' }}
                >
                  <AccountCard
                    title={account.title}
                    subtitle={account.subtitle}
                    balanceText={formatAccountBalance(account.balanceKopecks)}
                    onPress={() => router.push({
                      pathname: '/add-account',
                      params: { accountId: account.id },
                    })}
                  />
                </View>
              ))}
            </ScrollView>
          )}
        </View>

        {/* ТОЧКИ ПЕРЕКЛЮЧЕНИЯ */}
        <View style={styles.paginationWrapper}>
          <Pagination
            total={accounts.length}
            activeIndex={activeIndex}
            onDotPress={scrollToIndex}
          />
        </View>

        {/* КНОПКИ */}
        <View style={styles.actions}>
          <Pressable
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && { opacity: 0.8 },
            ]}
            onPress={() => router.push('/add-account')}
          >
            <Text style={styles.buttonText}>
              Добавить счет
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && { opacity: 0.8 },
            ]}
            onPress={openMenu}
          >
            <Text style={styles.secondaryButtonText}>
              Перейти в меню
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 34,
    paddingTop: 35,
  },

  screenTitle: {
    fontSize: 28,
    color: colors.text,
    fontWeight: '400',
  },

  scrollContent: {
    paddingBottom: 40,
  },

  balanceBlock: {
    paddingHorizontal: 34,
    marginTop: 20,
  },

  balanceLabel: {
    fontSize: 20,
    color: '#767070',
    fontWeight: '400',
  },

  totalBalance: {
    fontSize: 36,
    fontWeight: '600',
    color: '#000000',
    marginTop: 4,
  },

  carouselWrapper: {
    marginTop: 10,
    height: 250,
  },

  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  paginationWrapper: {
    marginTop: 20,
  },

  actions: {
    marginTop: 40,
    paddingHorizontal: 34,
    gap: 16,
  },

  primaryButton: {
    width: '100%',
    height: 56,
    backgroundColor: '#116F63',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#000000',
  },

  buttonText: {
    color: '#F6F8FC',
    fontSize: 24,
    fontWeight: '400',
    textAlign: 'center',
  },

  secondaryButton: {
    width: '100%',
    height: 56,
    backgroundColor: '#E5F0ED',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },

  secondaryButtonText: {
    color: '#116F63',
    fontSize: 24,
    fontWeight: '400',
    textAlign: 'center',
  },
});
