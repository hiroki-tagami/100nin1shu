// 音まわりの状態（オン・オフ）と AudioContext の準備をまとめたフックです。

import { useEffect, useRef } from 'react';
import { useStoredSetting, isBoolean } from './hooks';
import { startKotoLoop, stopCheer } from './sounds';

/** 音のオン・オフと、その切り替えを返します。 */
export function useAudio(playing: boolean) {
  const audioRef = useRef<AudioContext | null>(null);
  const [soundOn, setSoundOn] = useStoredSetting('soundOn', true, isBoolean);
  const [bgmOn, setBgmOn] = useStoredSetting('bgmOn', true, isBoolean);
  const [voiceOn, setVoiceOn] = useStoredSetting('voiceOn', true, isBoolean);

  /**
   * 音の準備をします。
   * ブラウザーはユーザー操作なしに音を出せないため、ボタンを押したときに呼びます。
   */
  function enableAudio() {
    if (typeof AudioContext === 'undefined') return;
    try {
      const context = audioRef.current ?? new AudioContext();
      audioRef.current = context;
      if (context.state !== 'running') void context.resume().catch(() => {});
    } catch {
      // 音声デバイスが使えない環境でもゲームは続けられます。
    }
  }

  useEffect(() => () => {
    void audioRef.current?.close().catch(() => {});
  }, []);

  // プレイ中だけ BGM を流します。
  useEffect(() => {
    const context = audioRef.current;
    if (!playing || !bgmOn || !context) return;
    return startKotoLoop(context);
  }, [playing, bgmOn]);

  useEffect(() => () => stopCheer(), []);

  function toggleSound() {
    if (!soundOn) enableAudio();
    setSoundOn(!soundOn);
  }

  function toggleMusic() {
    if (!bgmOn) enableAudio();
    setBgmOn(!bgmOn);
  }

  function toggleVoice() {
    if (voiceOn) stopCheer();
    setVoiceOn(!voiceOn);
  }

  return {
    audioRef,
    soundOn,
    bgmOn,
    voiceOn,
    enableAudio,
    toggleSound,
    toggleMusic,
    toggleVoice,
  };
}
