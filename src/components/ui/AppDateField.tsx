import React from 'react';
import { Pressable, Text, StyleSheet, Image } from 'react-native';

const iconChevronDown = require('../../assets/icon-chevron-down.png');

interface AppDateFieldProps {
  value?: string;
  placeholder?: string;
  onPress: () => void;
}

export const AppDateField: React.FC<AppDateFieldProps> = ({ value, placeholder = 'Выберите дату', onPress }) => {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.container, pressed && styles.pressed]}>
      <Text style={value ? styles.valueText : styles.placeholderText}>
        {value || placeholder}
      </Text>
      <Image source={iconChevronDown} style={styles.chevron} resizeMode="contain" />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: 60,
    backgroundColor: '#E5F0ED',
    borderRadius: 16,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pressed: {
    opacity: 0.8,
  },
  placeholderText: {
    fontSize: 20,
    color: '#116F63', // Цвет текста из Figma
  },
  valueText: {
    fontSize: 20,
    color: '#000000',
  },
  chevron: { width: 24, height: 24 },
});
