import { useLocalSearchParams } from 'expo-router';

import { ActorPage } from '@/library/ActorPage';

export default function ActorRoute() {
  const { name } = useLocalSearchParams<{ name: string }>();
  return <ActorPage name={name} filing="actor" />;
}
