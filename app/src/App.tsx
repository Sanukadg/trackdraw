import { useState } from 'react';
import { recordScore } from './data/storage.ts';
import { loadIndex } from './data/tracks.ts';
import { Draw, type RoundResult } from './pages/Draw.tsx';
import { Home } from './pages/Home.tsx';
import { Reveal } from './pages/Reveal.tsx';
import type { Level } from './scoring/hints.ts';

type Route =
  | { name: 'home' }
  | { name: 'draw'; trackId: string; level: Level; daily: boolean; key: number }
  | { name: 'reveal'; round: RoundResult; daily: boolean; newBest: boolean };

export function App() {
  const [route, setRoute] = useState<Route>({ name: 'home' });
  const [level, setLevel] = useState<Level>('medium');

  const play = (trackId: string, lvl: Level, daily = false) => {
    setRoute({ name: 'draw', trackId, level: lvl, daily, key: Date.now() });
    window.scrollTo(0, 0);
  };

  switch (route.name) {
    case 'home':
      return <Home level={level} onLevel={setLevel} onPlay={play} />;
    case 'draw':
      return (
        <Draw
          key={route.key}
          trackId={route.trackId}
          level={route.level}
          daily={route.daily}
          onBack={() => setRoute({ name: 'home' })}
          onScored={(round) => {
            const newBest = recordScore(round.track.id, round.level, round.result.total);
            setRoute({ name: 'reveal', round, daily: route.daily, newBest });
            window.scrollTo(0, 0);
          }}
        />
      );
    case 'reveal': {
      const { round } = route;
      return (
        <Reveal
          round={round}
          daily={route.daily}
          newBest={route.newBest}
          onHome={() => setRoute({ name: 'home' })}
          onRetry={() => play(round.track.id, round.level, route.daily)}
          onNext={async () => {
            const idx = await loadIndex();
            const i = idx.findIndex((t) => t.id === round.track.id);
            play(idx[(i + 1) % idx.length].id, round.level);
          }}
        />
      );
    }
  }
}
