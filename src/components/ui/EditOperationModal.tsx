import React from 'react';
import { AddOperationModal } from './AddOperationModal';

type Props = React.ComponentProps<typeof AddOperationModal>;

// Все виды операций редактируются в той же форме, в которой создаются.
export function EditOperationModal(props: Props & { editing: NonNullable<Props['editing']> }) {
  return <AddOperationModal {...props} visible lockMode />;
}
