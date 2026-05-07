'use client';

import { useState } from 'react';
import BroadcastList from './BroadcastList';
import BroadcastComposer from './BroadcastComposer';
import BroadcastDetail from './BroadcastDetail';

type View = { kind: 'list' } | { kind: 'create' } | { kind: 'detail'; id: string };

export default function BroadcastsRoot() {
  const [view, setView] = useState<View>({ kind: 'list' });

  return (
    <div className="max-w-7xl mx-auto p-6">
      {view.kind === 'list' && (
        <BroadcastList
          onCreate={() => setView({ kind: 'create' })}
          onOpen={(id) => setView({ kind: 'detail', id })}
        />
      )}
      {view.kind === 'create' && (
        <BroadcastComposer
          onCancel={() => setView({ kind: 'list' })}
          onCreated={(id) => setView({ kind: 'detail', id })}
        />
      )}
      {view.kind === 'detail' && (
        <BroadcastDetail id={view.id} onBack={() => setView({ kind: 'list' })} />
      )}
    </div>
  );
}
