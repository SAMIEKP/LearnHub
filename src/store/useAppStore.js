import { create } from 'zustand';
import { clearLocalSession, restoreLocalSession } from '../auth/localAuth';
import { deleteAllNotifications, deleteNotification } from '../api/notifications';

let actionTimer;
const initialUser = restoreLocalSession();

export const useAppStore = create((set, get) => ({
  // Auth state
  user: initialUser,
  isAuthenticated: Boolean(initialUser),

  // UI state
  actionMessage: '',
  notifications: [],

  // Auth actions
  login: (userData) => set({
    user: userData,
    isAuthenticated: true,
  }),

  logout: () => {
    try {
      clearLocalSession();
    } catch (error) {
      console.error('Unable to clear the local Learn Hub session:', error);
    }
    set({ user: null, isAuthenticated: false });
  },

  register: (userData) => set({
    user: userData,
    isAuthenticated: true,
  }),
  updateUser: (userData) => set((state) => ({
    user: { ...state.user, ...userData },
  })),

  // UI actions
  showAction: (message, duration = 2600) => {
    window.clearTimeout(actionTimer);
    set({ actionMessage: message });
    actionTimer = window.setTimeout(() => set({ actionMessage: '' }), duration);
  },
  addNotification: (notification) => set((state) => ({
    notifications: [{ id: Date.now(), ...notification }, ...state.notifications],
  })),
  replaceServerNotifications: (serverNotifications) => set((state) => ({
    notifications: [
      ...serverNotifications,
      ...state.notifications.filter((notification) => typeof notification.id === 'number'),
    ],
  })),
  clearStoredNotifications: () => set({ notifications: [] }),
  removeNotification: async (notificationId) => {
    if (get().isAuthenticated && typeof notificationId === 'string') {
      try {
        await deleteNotification(notificationId);
      } catch (error) {
        console.error('Unable to delete notification:', error);
      }
    }
    set((state) => ({
      notifications: state.notifications.filter((notification) => notification.id !== notificationId),
    }));
  },
  clearNotifications: async () => {
    if (get().isAuthenticated) {
      try {
        await deleteAllNotifications();
      } catch (error) {
        console.error('Unable to delete stored notifications:', error);
      }
    }
    set({ notifications: [] });
  },
}));
