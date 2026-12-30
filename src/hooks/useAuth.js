import { useAppStore } from '../store/useAppStore';

export function useAuth() {
  const appUser = useAppStore((state) => state.user);
  const isSignedIn = useAppStore((state) => state.isAuthenticated);

  return {
    isConfigured: true,
    isLoaded: true,
    isSignedIn,
    user: appUser,
    profile: null,
    appUser,
    isLoading: false,
    session: isSignedIn && appUser ? { user: appUser } : null,
  };
}

export default useAuth;
