import type {ProfileClient} from './profile-client'

export async function displayName(client: ProfileClient, id: string): Promise<string> {
  const profile = await client.load(id)
  return profile.nickname || id
}
