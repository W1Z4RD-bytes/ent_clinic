import { createContext, useContext } from 'react';
import { useApi } from './api.js';

const SettingsContext = createContext({});

export function SettingsProvider({ children }) {
  const { data } = useApi('/settings', {});
  return <SettingsContext.Provider value={data || {}}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
