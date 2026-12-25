export interface Profile {
  id: string
  nickname: string
}

export class ProfileClient {
  constructor(private readonly baseUrl: string) {}

  async load(id: string): Promise<Profile> {
    const res = await fetch(`${this.baseUrl}/profiles/${encodeURIComponent(id)}`)
    if (!res.ok) throw new Error(`load profile failed: ${res.status}`)
    return (await res.json()) as Profile
  }
}
