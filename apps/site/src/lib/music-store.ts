import { useEffect, useRef, useState } from 'react';
import { defaultExperience, type Track, type PlayerConfig } from '@folio/shared';
import { mediaPath } from './paths';
import { MusicStore, initialMusicState, type MusicState } from './music-state';
type MusicOptions = { config?: PlayerConfig; preview?: boolean; mediaBase?: string };

let store: MusicStore | undefined;
export function getMusicStore() { if (!store) store = new MusicStore(new Audio(), mediaPath); return store; }
export function useMusic(tracks: Track[], options: MusicOptions = {}) {
  const [state, setState] = useState<MusicState>(initialMusicState);
  const [ready, setReady] = useState(false);
  const previewStore = useRef<MusicStore | undefined>(undefined);
  const config = options.config ?? defaultExperience.player;
  const getPlayer = () => {
    if (!options.preview) return getMusicStore();
    if (!previewStore.current) previewStore.current = new MusicStore(new Audio(), file => (options.mediaBase ?? '/api/editor/media/') + encodeURIComponent(file));
    return previewStore.current;
  };
  useEffect(() => {
    const player = getPlayer();
    player.applyDefaults(config);
    player.listeners.add(setState); player.configure(tracks); setState(player.state); setReady(true);
    return () => { player.listeners.delete(setState); };
  }, [tracks, config, options.preview, options.mediaBase]);
  useEffect(() => () => { previewStore.current?.dispose(); previewStore.current = undefined; }, []);
  const queue = ready ? getPlayer().queue() : tracks;
  return { state, track: ready ? tracks.find(track => track.id === state.trackId) : tracks[0], queue, player: getPlayer };
}

export const musicTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
