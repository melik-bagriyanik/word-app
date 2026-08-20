import { useLocalSearchParams } from 'expo-router';

import { Placeholder } from '@/components/ui/Placeholder';

export default function StoryReaderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return (
    <Placeholder
      title="Hikâye"
      note={`Vurgulanan kelimelere dokun, anlamını gör. id: ${id}`}
      step={15}
    />
  );
}
