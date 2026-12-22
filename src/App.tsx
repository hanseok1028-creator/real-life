import { useEffect, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { ConfirmDialog, EndingOverlay, EventChoiceModal, ToastHost } from './components/Overlays';
import { HangoutOverlay } from './components/HangoutOverlay';
import { HomeScreen } from './screens/HomeScreen';
import { MapScreen } from './screens/MapScreen';
import { NewLifeScreen } from './screens/NewLifeScreen';
import { RelationsScreen } from './screens/RelationsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { StatusScreen } from './screens/StatusScreen';
import { GameStateProvider } from './state/GameStateContext';
import { useGameState } from './state/useGameState';
import { BackNavigationProvider, ExitToast } from './state/BackNavigation';

function ScreenRouter() {
  const { state } = useGameState();

  switch (state.activeTab) {
    case 'status':
      return <StatusScreen />;
    case 'relations':
      return <RelationsScreen />;
    case 'map':
      return <MapScreen />;
    case 'settings':
      return <SettingsScreen />;
    case null:
      return <HomeScreen />;
    default:
      return <HomeScreen />;
  }
}

function GameShell() {
  const { state, actions } = useGameState();
  const [endingDismissed, setEndingDismissed] = useState(false);
  const endingKey = state.world?.ending ? `${state.world.createdAt}-${state.world.ending.dateLabel}` : null;

  useEffect(() => {
    setEndingDismissed(false);
  }, [endingKey]);

  if (!state.ready) {
    return (
      <div className="boot-screen" aria-busy="true" aria-label="불러오는 중">
        <div className="boot-screen__logo">REAL LIFE</div>
        <p className="boot-screen__text">인생을 불러오는 중…</p>
      </div>
    );
  }

  const showNewLife = state.showNewLife || !state.world;
  const screenKey = showNewLife ? 'new-life' : state.activeTab ?? 'home';

  return (
    <div className="app-viewport">
      <div className="app-shell" data-screen={screenKey}>
        <div className="app-content" key={screenKey}>
          {showNewLife ? <NewLifeScreen /> : <ScreenRouter />}
        </div>
        {!showNewLife ? <BottomNav /> : null}

        {!showNewLife && state.world?.ending && !endingDismissed ? (
          <EndingOverlay
            world={state.world}
            onClose={() => setEndingDismissed(true)}
            onNewLife={() => {
              setEndingDismissed(true);
              void actions.enterNewLifeScreen();
            }}
          />
        ) : null}

        <EventChoiceModal />
        <HangoutOverlay />
        <ConfirmDialog />
        <ToastHost />
        <ExitToast />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <GameStateProvider>
      <BackNavigationProvider>
        <GameShell />
      </BackNavigationProvider>
    </GameStateProvider>
  );
}
