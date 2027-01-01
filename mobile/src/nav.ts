import { router } from 'expo-router';

import type { Filing } from '@/library/kinds';

/** Leave a full-screen route. Opened straight from a link there is nothing behind it: go Home. */
export function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export const openActor = (name: string, filing: Filing = 'actor') =>
  router.push({ pathname: filing === 'series' ? '/series/[name]' : '/actor/[name]', params: { name } });

export type ActorOrder = 'name' | 'count' | 'recent';

/** The Actors tab in this order, on its people or on the anime series. */
export const openActors = (order: ActorOrder, filing: Filing = 'actor') =>
  router.navigate({ pathname: '/actors', params: { order, of: filing } });

export const openTag = (name: string) => router.push({ pathname: '/tag/[name]', params: { name } });

export const openDetails = (id: string) => router.push({ pathname: '/media/[id]', params: { id } });

/** From the player: back to that video's page if it was opened from there, or to a new one in its place. */
export const leaveForDetails = (id: string) => router.dismissTo({ pathname: '/media/[id]', params: { id } });

/** From the player, however deep it was opened. */
export const leaveForHome = () => router.dismissTo('/');

/** Without `at` the player picks up where the user left off; pass 0 to start over. */
export const playVideo = (id: string, at?: number) =>
  router.push({ pathname: '/player/[id]', params: { id, at: at === undefined ? undefined : String(at) } });

export const readComic = (id: string, title: string, page?: number) =>
  router.push({ pathname: '/reader/[id]', params: { id, title, page: page ? String(page) : undefined } });
