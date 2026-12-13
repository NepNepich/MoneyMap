import React, { useRef } from 'react';
import { Text } from 'react-native';
import { FormModal } from './FormModal';

export interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal = (props: ConfirmModalProps) =>
  props.visible ? <Confirmation {...props} /> : null;

function Confirmation({ title, message, confirmText = 'Подтвердить', cancelText, destructive,
  onConfirm, onCancel }: ConfirmModalProps) {
  const submitted = useRef(false);
  const confirm = () => {
    if (submitted.current) return;
    submitted.current = true;
    onConfirm();
  };
  return (
    <FormModal title={title} confirmText={confirmText} cancelText={cancelText}
      destructive={destructive} onSave={confirm} onClose={onCancel}>
      <Text style={{ fontSize: 16, marginBottom: 12 }}>{message}</Text>
    </FormModal>
  );
}
