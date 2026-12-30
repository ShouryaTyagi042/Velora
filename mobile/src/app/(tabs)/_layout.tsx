import { NativeTabs } from 'expo-router/native-tabs';

import { Platform } from 'react-native';

import { font, useColors } from '@/theme/theme';

/**
 * iOS insets a list for the tab bar only when it is the first thing on the page, and ours sit under a
 * heading: pages do it themselves (useTabInset). On Android the same switch would let pages run
 * under the bar, so it stays off there.
 */
const own = Platform.OS === 'ios';

/** Native tab bar: Liquid Glass on iOS 26, minimises while scrolling; Material on Android. */
export default function TabsLayout() {
  const c = useColors();
  return (
    <NativeTabs
      minimizeBehavior="onScrollDown"
      disableTransparentOnScrollEdge
      tintColor={c.text}
      labelStyle={{ fontFamily: font.medium }}>
      <NativeTabs.Trigger name="index" disableAutomaticContentInsets={own}>
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="actors" disableAutomaticContentInsets={own}>
        <NativeTabs.Trigger.Label>Actors</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} md="group" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="comics" disableAutomaticContentInsets={own}>
        <NativeTabs.Trigger.Label>Comics</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'book', selected: 'book.fill' }} md="menu_book" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="shorts" disableAutomaticContentInsets={own}>
        <NativeTabs.Trigger.Label>Shorts</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'play.rectangle.on.rectangle', selected: 'play.rectangle.on.rectangle.fill' }}
          md="smart_display"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="search" disableAutomaticContentInsets={own} role="search">
        <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
