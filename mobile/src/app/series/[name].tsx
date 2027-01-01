import { useLocalSearchParams } from 'expo-router';

import { ActorPage } from '@/library/ActorPage';

export default function SeriesRoute() {
  const { name } = useLocalSearchParams<{ name: string }>();
  return <ActorPage name={name} filing="series" />;
}
