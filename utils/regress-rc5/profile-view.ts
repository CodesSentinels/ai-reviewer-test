import type {ProfileClient} from './profile-client'

export async function displayName(
  client: ProfileClient,
  id: string,
  signal?: AbortSignal
): Promise<string> {
  const profile = await client.fetchProfile(id, signal)
  return profile.nickname || id
}
