"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { api, type CareerProfile } from "@/lib/api";

interface ProfileContextValue {
  profile: CareerProfile | null;
  loadingDemo: boolean;
  setProfile: (p: CareerProfile | null) => void;
  loadDemoPersona: (slug: string) => Promise<CareerProfile | null>;
}

const STORAGE_KEY = "careerpulse_active_profile_v1";

const ProfileContext = createContext<ProfileContextValue>({
  profile: null,
  loadingDemo: false,
  setProfile: () => {},
  loadDemoPersona: async () => null,
});

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfileState] = useState<CareerProfile | null>(null);
  const [loadingDemo, setLoadingDemo] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        setProfileState(JSON.parse(saved) as CareerProfile);
      }
    } catch {
      // ignore invalid storage
    }
  }, []);

  const setProfile = (p: CareerProfile | null) => {
    setProfileState(p);
    try {
      if (p) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  const loadDemoPersona = async (slug: string): Promise<CareerProfile | null> => {
    setLoadingDemo(true);
    try {
      const loaded = await api.loadDemo(slug);
      setProfile(loaded);
      return loaded;
    } catch {
      return null;
    } finally {
      setLoadingDemo(false);
    }
  };

  return (
    <ProfileContext.Provider
      value={{ profile, loadingDemo, setProfile, loadDemoPersona }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

export function useActiveProfile() {
  return useContext(ProfileContext);
}
