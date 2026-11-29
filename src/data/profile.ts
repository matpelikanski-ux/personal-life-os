import { useLiveQuery } from 'dexie-react-hooks';
import { getDb } from '../db/local';
import { save } from '../db/repo';
import { DEFAULT_PROFILE } from '../domain/plan';
import type { Profile } from '../domain/schema';
import { scheduleSync } from '../sync/service';

type ProfileData = Omit<Profile, 'updated_at' | 'deleted_at'>;

/** Profil (jeden rekord o id „profile”); bez zapisanego profilu zwraca wartości domyślne. */
export function useProfile(): ProfileData | undefined {
  return useLiveQuery(async () => {
    const p = await getDb().profiles.get('profile');
    return p && p.deleted_at === null ? p : { ...DEFAULT_PROFILE };
  }, []);
}

export async function saveProfile(patch: Partial<ProfileData>): Promise<void> {
  const prev = await getDb().profiles.get('profile');
  const current = prev && prev.deleted_at === null ? prev : DEFAULT_PROFILE;
  await save(getDb(), 'profiles', { ...current, ...patch, id: 'profile' });
  scheduleSync();
}
