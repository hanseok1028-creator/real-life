import { useContext } from 'react';
import { GameStateContext, type GameStateContextValue } from './GameStateContext';

/** GameStateProvider 내부에서 게임 상태와 액션을 꺼내 쓴다 */
export function useGameState(): GameStateContextValue {
  const context = useContext(GameStateContext);
  if (!context) {
    throw new Error('useGameState must be used inside <GameStateProvider>.');
  }
  return context;
}
