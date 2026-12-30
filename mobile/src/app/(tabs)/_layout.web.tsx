import { Tabs } from 'expo-router/js-tabs';

import { Icon, type IconName } from '@/components/Icon';
import { font, RAIL_WIDTH, space, useColors, useWide } from '@/theme/theme';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'actors', title: 'Actors', icon: 'actors' },
  { name: 'comics', title: 'Comics', icon: 'comic' },
  { name: 'shorts', title: 'Shorts', icon: 'shorts' },
  { name: 'search', title: 'Search', icon: 'search' },
];

/**
 * The browser's tabs. The native tab bar's web version floats over the page and cuts off at phone
 * width; this one takes its own space: a bar at the bottom, or a rail at the side when there's room.
 */
export default function TabsLayout() {
  const c = useColors();
  const wide = useWide();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarVariant: wide ? 'material' : 'uikit',
        tabBarLabelPosition: 'below-icon',
        tabBarActiveTintColor: c.text,
        tabBarInactiveTintColor: c.textFaint,
        tabBarActiveBackgroundColor: 'transparent',
        tabBarLabelStyle: { fontFamily: font.medium, fontSize: 11 },
        tabBarStyle: {
          backgroundColor: c.raised,
          borderColor: 'transparent',
          ...(wide ? { width: RAIL_WIDTH, minWidth: RAIL_WIDTH } : { height: 60, paddingBottom: space.xs }),
        },
      }}>
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{ title: t.title, tabBarIcon: ({ color }) => <Icon name={t.icon} color={String(color)} /> }}
        />
      ))}
    </Tabs>
  );
}
