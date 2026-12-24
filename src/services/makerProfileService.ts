import { storeGet, storeList, storeSet } from '../lib/supabaseStore';
import { MakerProfile, UserProfile } from '../types';

const MAKER_PROFILES_COLLECTION = 'maker_profiles';

export const makerProfileService = {
  /**
   * Cleans and formats a username handle into a URL-friendly slug.
   */
  formatUsername(raw: string): string {
    return raw
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/--+/g, '-')
      .slice(0, 30);
  },

  /**
   * Fetches a maker profile by the owner's Firebase User ID.
   */
  async getMakerProfile(userId: string): Promise<MakerProfile | null> {
    if (!userId) return null;
    try {
      return await storeGet<MakerProfile>(MAKER_PROFILES_COLLECTION, userId, {
        authRequired: false,
      });
    } catch (error) {
      console.error('Error fetching maker profile:', error);
      return null;
    }
  },

  /**
   * Fetches a public maker profile by their unique username slug.
   */
  async getMakerProfileByUsername(username: string): Promise<MakerProfile | null> {
    if (!username) return null;
    const cleanUsername = username.toLowerCase().trim();
    try {
      const profiles = await storeList<MakerProfile>(MAKER_PROFILES_COLLECTION, {
        authRequired: false,
      });
      const byUsername = profiles.find(
        (p) => (p.username || '').toLowerCase() === cleanUsername
      );
      if (byUsername) return byUsername;

      // Fallback: check if the username parameter was actually a userId
      return await this.getMakerProfile(username);
    } catch (error) {
      console.error('Error querying maker profile by username:', error);
      return null;
    }
  },

  /**
   * Verifies if a given username is available for use.
   */
  async checkUsernameAvailable(username: string, currentUserId?: string): Promise<boolean> {
    const clean = this.formatUsername(username);
    if (!clean || clean.length < 3) return false;
    try {
      const profiles = await storeList<MakerProfile>(MAKER_PROFILES_COLLECTION, {
        authRequired: false,
      });
      const conflict = profiles.find(
        (p) => (p.username || '').toLowerCase() === clean && p.userId !== currentUserId
      );
      return !conflict;
    } catch (error) {
      console.error('Error checking username availability:', error);
      return false;
    }
  },

  /**
   * Initializes or creates a default maker profile from the base user profile.
   * Default is privacy-safe: isPublic is false until student chooses to publish.
   */
  async getOrCreateMakerProfile(userProfile: UserProfile): Promise<MakerProfile> {
    const existing = await this.getMakerProfile(userProfile.uid);
    if (existing) return existing;

    let baseSlug = this.formatUsername(userProfile.name || 'maker');
    if (!baseSlug || baseSlug.length < 3) {
      baseSlug = `maker-${userProfile.uid.slice(0, 6)}`;
    }

    let candidate = baseSlug;
    let counter = 1;
    while (counter < 10 && !(await this.checkUsernameAvailable(candidate, userProfile.uid))) {
      candidate = `${baseSlug}-${counter}`;
      counter++;
    }

    const nowIso = new Date().toISOString();
    const defaultProfile: MakerProfile = {
      userId: userProfile.uid,
      displayName: userProfile.name || 'STEM Maker',
      username: candidate,
      avatarColor: userProfile.avatarColor || 'teal',
      bio: userProfile.bio || 'Young engineer and STEM builder passionate about robotics, IoT, and coding.',
      specialization: userProfile.specialization || 'Robotics & Automation',
      gradeLevel: userProfile.gradeLevel || 'Student Maker',
      skills: ['Circuit Assembly', 'Microcontrollers', 'Coding Logic'],
      isPublic: false,
      interests: ['Robotics', 'Hardware Prototyping'],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      await storeSet(MAKER_PROFILES_COLLECTION, userProfile.uid, defaultProfile, true);
      return defaultProfile;
    } catch (err) {
      console.error('Error creating default maker profile:', err);
      return defaultProfile;
    }
  },

  /**
   * Updates a student maker profile with new values.
   */
  async updateMakerProfile(
    userId: string,
    updates: Partial<MakerProfile>
  ): Promise<MakerProfile> {
    if (!userId) throw new Error('User ID is required');

    const payload: Record<string, any> = {
      ...updates,
      userId,
      updatedAt: new Date().toISOString(),
    };

    if (updates.username) {
      payload.username = this.formatUsername(updates.username);
    }

    return await storeSet<MakerProfile>(MAKER_PROFILES_COLLECTION, userId, payload, true);
  },
};
