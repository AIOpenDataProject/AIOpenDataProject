import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api.js';
import { homeFromServer, homeToServer, setSaved as writeSaved } from '../../lib/personalization.js';
import { clearPrefs, readHome, writeHome } from './homeLocation.js';

const keyFor = (viewer) => 'playlist.saved.v3.' + viewer;
function localSaved(viewer) {
  try { const value = JSON.parse(localStorage.getItem(keyFor(viewer)) || '[]'); return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : []; }
  catch { return []; }
}
function putLocalSaved(viewer, values) { try { localStorage.setItem(keyFor(viewer), JSON.stringify(values)); } catch { /* guest storage may be disabled */ } }

export default function usePersonalization({ viewer, member }) {
  const [state, setState] = useState({ owner: null, ready: false, home: null, saved: [], error: '' });
  const generation = useRef(0), current = useRef(viewer), busy = useRef(false);
  current.current = viewer;
  useEffect(() => {
    const version = ++generation.current;
    busy.current = false;
    const update = (value) => { if (version === generation.current) setState({ owner: viewer, error: '', ...value }); };
    if (!viewer) { update({ ready: false, home: null, saved: [] }); return; }
    if (!member) { update({ ready: true, home: readHome(viewer), saved: localSaved(viewer) }); return; }
    update({ ready: false, home: null, saved: [] });
    Promise.all([api.me.home(), api.me.saved()]).then(([home, saved]) => {
      update({ ready: true, home: homeFromServer(home.location), saved: saved.items.map((it) => it.key) });
    }).catch((e) => update({ ready: false, home: null, saved: [], error: e.message }));
    return () => { generation.current += 1; };
  }, [viewer, member]);
  const active = state.owner === viewer ? state : { ready: false, home: null, saved: [], error: '' };
  const run = async (work, next) => {
    if (!active.ready || !viewer) throw new Error('저장 정보를 불러온 후 다시 시도해 주세요.');
    if (busy.current) throw new Error('저장 중이에요. 잠시 후 다시 시도해 주세요.');
    busy.current = true;
    const version = generation.current;
    try {
      await work();
      if (current.current === viewer && generation.current === version) setState((s) => ({ ...s, ...next }));
    } finally { if (generation.current === version) busy.current = false; }
  };
  return {
    ...active,
    toggleSaved: (key) => {
      const on = !active.saved.includes(key), saved = on ? [...active.saved, key] : active.saved.filter((k) => k !== key);
      return run(() => member ? writeSaved(key, on) : putLocalSaved(viewer, saved), { saved });
    },
    saveHome: (home) => run(() => member ? api.me.saveHome(homeToServer(home)) : writeHome(viewer, home), { home }),
    clearSaved: () => run(() => member ? api.me.clearSaved() : putLocalSaved(viewer, []), { saved: [] }),
    reset: () => run(() => member ? api.me.clearHome() : clearPrefs(viewer, true), { home: null }),
  };
}
