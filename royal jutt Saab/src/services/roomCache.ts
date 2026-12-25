import { cacheStorage, getLocalStorage, setLocalStorage } from './localStorageCache';
import type { RoomSummary } from '../shared/types';

const ROOMS_CACHE_KEY = 'royal_jutt_cached_rooms_v1';

export function getCachedRooms(): RoomSummary[] {
  return cacheStorage.get<RoomSummary[]>(ROOMS_CACHE_KEY) || getLocalStorage<RoomSummary[]>(ROOMS_CACHE_KEY) || [];
}

export function setCachedRooms(rooms: RoomSummary[]): void {
  cacheStorage.set(ROOMS_CACHE_KEY, rooms);
  setLocalStorage(ROOMS_CACHE_KEY, rooms);
}
