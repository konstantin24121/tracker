import { Route, Routes } from 'react-router';
import { RequireAuth } from './auth/RequireAuth';
import { AppLayout } from './layout/AppLayout';
import { AgentDetailPage } from './pages/AgentDetailPage';
import { AgentsPage } from './pages/AgentsPage';
import { ConnectionDetailPage } from './pages/ConnectionDetailPage';
import { ConnectionsPage } from './pages/ConnectionsPage';
import { DevPage } from './pages/DevPage';
import { FlowPage } from './pages/FlowPage';
import { FlowViewPage } from './pages/FlowViewPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { TeamPage } from './pages/TeamPage';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/flows/:flowId" element={<FlowViewPage />} />
          <Route path="/flows/:flowId/edit" element={<FlowPage />} />
          <Route path="/team" element={<TeamPage />} />
          <Route path="/connections" element={<ConnectionsPage />} />
          <Route path="/connections/:kind" element={<ConnectionDetailPage />} />
          <Route path="/agents" element={<AgentsPage />} />
          <Route path="/agents/:kind" element={<AgentDetailPage />} />
          <Route path="/dev" element={<DevPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
