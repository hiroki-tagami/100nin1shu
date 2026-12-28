// 音まわりの状態（オン・オフ）と AudioContext の準備をまとめたフックです。
//
// ブラウザーには「ユーザーが操作するまでは音を出せない」という決まりがあります。
// そのため、ボタンが押されたタイミングで音の準備（enableAudio）を行います。

import { useEffect, useRef, useState } from 'react';
import { useStoredSetting, isBoolean } from './hooks';
import { startKotoLoop, stopCheer } from './sounds';

/**
 * 音のオン・オフと、その切り替えを返します。
 *
 * @param playing プレイ中かどうか。BGM はプレイ中だけ流します。
 */
export function useAudio(playing: boolean) {
  /** 音を出すための AudioContext。最初はまだ作られていないので null です。 */
  const audioRef = useRef<AudioContext | null>(null);

  /**
   * 音の準備ができたかどうか。
   * useRef は値を変えても画面を描き直さないため、BGM の開始判定には
   * state も必要になります（準備できた瞬間に BGM を鳴らすため）。
   */
  const [audioReady, setAudioReady] = useState(false);

  /** 効果音（打鍵音・延長音）を鳴らすか。設定はブラウザーに保存されます。 */
  const [soundOn, setSoundOn] = useStoredSetting('soundOn', true, isBoolean);
  /** BGM を流すか。 */
  const [bgmOn, setBgmOn] = useStoredSetting('bgmOn', true, isBoolean);
  /** 応援の掛け声を読み上げるか。 */
  const [voiceOn, setVoiceOn] = useStoredSetting('voiceOn', true, isBoolean);

  /**
   * 音の準備をします。
   * ブラウザーはユーザー操作なしに音を出せないため、ボタンを押したときに呼びます。
   */
  function enableAudio() {
    // 音を扱えない環境では何もしません。
    if (typeof AudioContext === 'undefined') return;
    try {
      // まだ作っていなければ作り、すでにあれば使い回します。
      // 作った（または再開した）ことを state にも伝え、BGM の再生を始めます。
      const context = audioRef.current ?? new AudioContext();
      audioRef.current = context;
      setAudioReady(true);
      // 一時停止している状態なら再開します。
      if (context.state !== 'running') void context.resume().catch(() => {});
    } catch {
      // 音声デバイスが使えない環境でもゲームは続けられます。
    }
  }

  // 画面を離れるときに音の装置を片づけます。
  useEffect(() => () => {
    void audioRef.current?.close().catch(() => {});
  }, []);

  // プレイ中だけ BGM を流します。プレイが終わったら停止します。
  // audioReady を依存に入れているのは、音の準備が後から終わった場合にも
  // 鳴り始めるようにするためです（キーボード操作で開始したときなど）。
  useEffect(() => {
    const context = audioRef.current;
    if (!playing || !bgmOn || !context) return;
    // startKotoLoop は「停止する関数」を返すので、そのまま後片づけに使えます。
    return startKotoLoop(context);
  }, [playing, bgmOn, audioReady]);

  // 画面を離れるときに、読み上げ中の掛け声を止めます。
  useEffect(() => () => stopCheer(), []);

  /** 効果音のオン・オフを切り替えます。オフからオンにするときは音の準備もします。 */
  function toggleSound() {
    if (!soundOn) enableAudio();
    setSoundOn(!soundOn);
  }

  /** BGM のオン・オフを切り替えます。 */
  function toggleMusic() {
    if (!bgmOn) enableAudio();
    setBgmOn(!bgmOn);
  }

  /** 応援音声のオン・オフを切り替えます。オフにするときは読み上げを止めます。 */
  function toggleVoice() {
    if (voiceOn) stopCheer();
    setVoiceOn(!voiceOn);
  }

  return {
    audioRef,   // 効果音を鳴らすときに使います
    soundOn,    // 効果音の設定値
    bgmOn,      // BGM の設定値
    voiceOn,    // 応援音声の設定値
    enableAudio, // 音の準備
    toggleSound, // 効果音の切り替え
    toggleMusic, // BGM の切り替え
    toggleVoice, // 応援音声の切り替え
  };
}
