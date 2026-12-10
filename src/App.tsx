// Root: the start screens when no game runs (title, new game, saves, settings), the game screen otherwise.
import { useEffect } from 'react';
import { useStore } from './game/store';
import { clearToasts, DialogHost, Toaster } from './ui/kit';
import GameScreen from './ui/shell/GameScreen';
import StartScreens from './ui/start/StartScreens';

export default function App() {
  const ui = useStore();
  const playing = !!ui.game;
  useEffect(() => clearToasts(), [playing]);
  return (
    <>
      {ui.game ? (
        <GameScreen />
      ) : (
        <>
          <StartScreens />
          <Toaster />
        </>
      )}
      <DialogHost />
    </>
  );
}
