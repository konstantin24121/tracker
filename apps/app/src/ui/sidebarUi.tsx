import { createContext, useContext } from 'react';

export type SidebarUi = {
  compact: boolean;
  open: boolean;
  pinned: boolean;
  onToggleEnter: () => void;
  onToggleLeave: () => void;
  onSidebarEnter: () => void;
  onSidebarLeave: () => void;
  onToggleClick: () => void;
};

export const SidebarUiContext = createContext<SidebarUi | null>(null);

export function useSidebarUi(): SidebarUi | null {
  return useContext(SidebarUiContext);
}
