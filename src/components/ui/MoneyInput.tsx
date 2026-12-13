import React, { useState } from 'react';
import { Text, type TextInputProps } from 'react-native';
import { AppTextField } from './AppTextField';
import { parseAmountToKopeyks } from '../../utils/money';

export interface MoneyInputProps extends Omit<TextInputProps, 'value' | 'defaultValue' | 'onChangeText'> {
  value: string;
  onChangeText: (value: string) => void;
  allowNegative?: boolean;
  onValidityChange?: (valid: boolean) => void;
  error?: string;
}

export function MoneyInput({ value, onChangeText, allowNegative = false, error, onValidityChange, ...props }: MoneyInputProps) {
  const [warning, setWarning] = useState('');
  // Убираем разрядные пробелы в поле, чтобы удаление одной цифры не ломало группировку.
  const editable = value.replace(/[ \u00A0\u202F]/g, '');
  const change = (text: string) => {
    const raw = text.trim();
    const unsigned = allowNegative && raw.startsWith('-') ? raw.slice(1) : raw;
    if (unsigned !== '' && !/^(?:\d+|\d{1,3}(?:[ \u00A0\u202F]\d{3})+)(?:[.,]\d{0,2})?$/.test(unsigned)) {
      setWarning('Введите сумму с точностью до двух знаков после запятой');
      onValidityChange?.(false);
      return;
    }
    if (unsigned && parseAmountToKopeyks(raw.replace(/[.,]$/, '')) === null) {
      setWarning('Сумма слишком велика');
      onValidityChange?.(false);
      return;
    }
    setWarning('');
    onValidityChange?.(true);
    onChangeText(raw);
  };

  return (
    <>
      <AppTextField {...props} keyboardType="decimal-pad" value={editable} onChangeText={change} />
      {!!(error || warning) && (
        <Text accessibilityRole="alert" style={{ color: '#BD4E4E', fontSize: 14, marginBottom: 8 }}>
          {error || warning}
        </Text>
      )}
    </>
  );
}
