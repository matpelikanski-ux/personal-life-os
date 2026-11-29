import { useSyncExternalStore } from 'react';
import { getSyncState, subscribeSync } from '../sync/service';

export const useSyncState = () => useSyncExternalStore(subscribeSync, getSyncState, getSyncState);
