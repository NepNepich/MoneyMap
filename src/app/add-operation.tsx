import { useRouter } from 'expo-router';
import { AddOperationModal } from '../components/ui/AddOperationModal';

export default function AddOperation() {
  const router = useRouter();
  return <AddOperationModal visible onClose={() => {
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  }} />;
}
