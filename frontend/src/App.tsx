import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { StoreProvider, useAuthStore } from './store/store';
import { SignIn } from './screens/SignIn';
import { LogoMark } from './ui/components';
import { TabBar } from './ui/components';
import { Today } from './screens/Today';
import { Rooms } from './screens/Rooms';
import { RoomDetail } from './screens/RoomDetail';
import { RoomEdit } from './screens/RoomEdit';
import { TaskEdit } from './screens/TaskEdit';
import { Maintenance } from './screens/Maintenance';
import { Family } from './screens/Family';
import { CleanSetup } from './screens/CleanSetup';
import { CleanSession } from './screens/CleanSession';
import { CleanDone } from './screens/CleanDone';
import { Settings } from './screens/Settings';

/** Screens that show the floating tab bar. Forms and the cleaning flow are full-screen. */
const TAB_ROUTES = [/^\/$/, /^\/rooms$/, /^\/rooms\/[^/]+$/, /^\/maintenance$/, /^\/family$/];

function Gate() {
  const { status, data } = useAuthStore();
  if (status === 'signedOut' || (status === 'error' && !data)) return <div className="app"><SignIn /></div>;
  if (!data) {
    return (
      <div className="app" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
        <LogoMark size={56} />
        <span className="meta" role="status">Opening your home…</span>
      </div>
    );
  }
  return <Shell />;
}

function Shell() {
  const { pathname } = useLocation();
  const showTabs = TAB_ROUTES.some((r) => r.test(pathname)) && pathname !== '/rooms/new';
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Today />} />
        <Route path="/rooms" element={<Rooms />} />
        <Route path="/rooms/new" element={<RoomEdit />} />
        <Route path="/rooms/:roomId" element={<RoomDetail />} />
        <Route path="/rooms/:roomId/edit" element={<RoomEdit />} />
        <Route path="/tasks/new" element={<TaskEdit />} />
        <Route path="/tasks/:taskId" element={<TaskEdit />} />
        <Route path="/maintenance" element={<Maintenance />} />
        <Route path="/family" element={<Family />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/clean" element={<CleanSetup />} />
        <Route path="/clean/session" element={<CleanSession />} />
        <Route path="/clean/done" element={<CleanDone />} />
        <Route path="*" element={<Today />} />
      </Routes>
      {showTabs && <TabBar />}
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Gate />
      </BrowserRouter>
    </StoreProvider>
  );
}
