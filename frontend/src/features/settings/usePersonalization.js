import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api.js';
import { applySavedOrder, insertAt, mergeReorderedSubset } from '../../lib/listOrder.js';
import { homeFromServer, homeToServer, setSaved as writeSaved } from '../../lib/personalization.js';
import { clearPrefs, readHome, writeHome } from './homeLocation.js';

const keyFor = (viewer) => 'playlist.saved.v3.' + viewer;
const orderKeyFor = (viewer) => 'playlist.saved.order.v1.' + viewer;
function localSaved(viewer) {
  try { const value = JSON.parse(localStorage.getItem(keyFor(viewer)) || '[]'); return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : []; }
  catch { return []; }
}
function putLocalSaved(viewer, values) { try { localStorage.setItem(keyFor(viewer), JSON.stringify(values)); } catch { /* guest storage may be disabled */ } }
function readSavedOrder(viewer) {
  try { const value = JSON.parse(localStorage.getItem(orderKeyFor(viewer)) || '[]'); return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : []; }
  catch { return []; }
}
function writeSavedOrder(viewer, values) { try { localStorage.setItem(orderKeyFor(viewer), JSON.stringify(values)); } catch { /* ignore */ } }

export default function usePersonalization({ viewer, member }) {
  const [state, setState] = useState({ owner: null, ready: false, home: null, saved: [], error: '' });
  const generation = useRef(0), current = useRef(viewer), busy = useRef(false);
  // 회원 저장 정보를 못 불러오면 잠시 뒤 자동으로 2번 더 시도하고, 그래도 안 되면 저장 버튼을 누를 때 다시 불러온다.
  const [attempt, setAttempt] = useState(0), autoTries = useRef(0);
  current.current = viewer;
  useEffect(() => { autoTries.current = 0; }, [viewer, member]);
  useEffect(() => {
    const version = ++generation.current;
    busy.current = false;
    const update = (value) => { if (version === generation.current) setState({ owner: viewer, error: '', ...value }); };
    if (!viewer) { update({ ready: false, home: null, saved: [] }); return; }
    if (!member) { update({ ready: true, home: readHome(viewer), saved: localSaved(viewer) }); return; }
    update({ ready: false, home: null, saved: [] });
    let timer;
    Promise.all([api.me.home(), api.me.saved()]).then(([home, saved]) => {
      const serverKeys = saved.items.map((it) => it.key);
      update({ ready: true, home: homeFromServer(home.location), saved: applySavedOrder(serverKeys, readSavedOrder(viewer)) });
    }).catch((e) => {
      if (version !== generation.current) return;
      if (autoTries.current < 2) {
        autoTries.current += 1;
        timer = setTimeout(() => setAttempt((n) => n + 1), 1500 * autoTries.current);
      } else update({ ready: false, home: null, saved: [], error: e.message });
    });
    return () => { clearTimeout(timer); generation.current += 1; };
  }, [viewer, member, attempt]);
  const active = state.owner === viewer ? state : { ready: false, home: null, saved: [], error: '' };
  const run = async (work, next) => {
    if (!active.ready && active.error) {
      setAttempt((n) => n + 1); // 실패한 채로 멈춰 있으면 다시 불러온다
      throw new Error('저장 정보를 다시 불러오고 있어요. 잠시 후 다시 시도해 주세요.');
    }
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
      return run(async () => {
        if (member) {
          await writeSaved(key, on);
          writeSavedOrder(viewer, saved);
        } else {
          putLocalSaved(viewer, saved);
        }
      }, { saved });
    },
    removeSaved: (key) => {
      if (!active.saved.includes(key)) return Promise.resolve();
      const saved = active.saved.filter((k) => k !== key);
      return run(async () => {
        if (member) {
          await writeSaved(key, false);
          writeSavedOrder(viewer, saved);
        } else {
          putLocalSaved(viewer, saved);
        }
      }, { saved });
    },
    restoreSaved: (key, index) => {
      const saved = insertAt(active.saved, key, index);
      return run(async () => {
        if (member) {
          await writeSaved(key, true);
          writeSavedOrder(viewer, saved);
        } else {
          putLocalSaved(viewer, saved);
        }
      }, { saved });
    },
    reorderSaved: (orderedKeys) => {
      if (!active.ready || !viewer) return;
      const saved = mergeReorderedSubset(active.saved, orderedKeys);
      if (member) writeSavedOrder(viewer, saved);
      else putLocalSaved(viewer, saved);
      setState((s) => (s.owner === viewer ? { ...s, saved } : s));
    },
    saveHome: (home) => run(() => member ? api.me.saveHome(homeToServer(home)) : writeHome(viewer, home), { home }),
    clearSaved: () => run(async () => {
      if (member) {
        await api.me.clearSaved();
        writeSavedOrder(viewer, []);
      } else {
        putLocalSaved(viewer, []);
      }
    }, { saved: [] }),
    reset: () => run(() => member ? api.me.clearHome() : clearPrefs(viewer, true), { home: null }),
  };
}
