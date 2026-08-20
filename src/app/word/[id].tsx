import { useLocalSearchParams } from 'expo-router';

import { Placeholder } from '@/components/ui/Placeholder';

export default function WordDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return (
    <Placeholder
      title="Kelime detayı"
      note={`Eş/zıt anlamlılar, ek örnekler, telaffuz. id: ${id}`}
      step={8}
    />
  );
}
