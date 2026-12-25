export interface Profile {
  id: string
  nickname: string
}

export class ProfileClient {
  constructor(private readonly baseUrl: string) {}

  async fetchProfile(id: string, signal?: AbortSignal): Promise<Profile> {
    const res = await fetch(`${this.baseUrl}/profiles/${encodeURIComponent(id)}`, {signal})
    if (!res.ok) throw new Error(`load profile failed: ${res.status}`)
    return (await res.json()) as Profile
  }
}
