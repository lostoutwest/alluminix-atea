import { create } from "zustand";

type RoofSnapshot = {
  position: number;
  moving: boolean;
  rain: boolean;
  wind: number;
  temperature: number;
  connected: boolean;
};

type RoofStoreState = RoofSnapshot & {
  userName: string;
  greeting: string;
  lightingLevel: number;
  musicTitle: string;
  musicSubtitle: string;
  sceneName: string;
  setPosition: (position: number) => void;
  setMoving: (moving: boolean) => void;
  setConnection: (connected: boolean) => void;
  setWeather: (
    weather: Partial<Pick<RoofSnapshot, "rain" | "wind" | "temperature">>,
  ) => void;
  toggleLighting: () => void;
  setProfile: (
    profile: Partial<Pick<RoofStoreState, "userName" | "greeting">>,
  ) => void;
  setDashboardContent: (
    content: Partial<
      Pick<RoofStoreState, "musicTitle" | "musicSubtitle" | "sceneName">
    >,
  ) => void;
  syncFromService: (snapshot: RoofSnapshot) => void;
  openRoof: () => void;
  closeRoof: () => void;
  stopRoof: () => void;
};

const initialState: RoofSnapshot = {
  position: 62,
  moving: false,
  rain: false,
  wind: 8,
  temperature: 22,
  connected: true,
};

export const useRoofStore = create<RoofStoreState>((set) => ({
  ...initialState,
  userName: "Matthew",
  greeting: "Good Evening",
  lightingLevel: 74,
  musicTitle: "Spotify",
  musicSubtitle: "Outdoor Lounge",
  sceneName: "Sunset Glow",
  setPosition: (position) =>
    set((state) => ({
      ...state,
      position: Math.max(0, Math.min(100, position)),
      moving: false,
    })),
  setMoving: (moving) => set({ moving }),
  setConnection: (connected) => set({ connected }),
  setWeather: (weather) =>
    set((state) => ({
      ...state,
      ...weather,
    })),
  toggleLighting: () =>
    set((state) => ({
      ...state,
      lightingLevel: state.lightingLevel > 0 ? 0 : 74,
    })),
  setProfile: (profile) => set((state) => ({ ...state, ...profile })),
  setDashboardContent: (content) =>
    set((state) => ({
      ...state,
      ...content,
    })),
  syncFromService: (snapshot) => set((state) => ({ ...state, ...snapshot })),
  openRoof: () =>
    set((state) => ({
      ...state,
      position: 100,
      moving: true,
    })),
  closeRoof: () =>
    set((state) => ({
      ...state,
      position: 0,
      moving: true,
    })),
  stopRoof: () =>
    set((state) => ({
      ...state,
      moving: false,
    })),
}));

export const getRoofStoreSnapshot = () => useRoofStore.getState();
