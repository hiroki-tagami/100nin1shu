// 音の再生をまとめたファイルです。
//
// 音源ファイルは使わず、ブラウザーの Web Audio API で音を合成しています。
// 画面のコードからは「playKeySound() を呼ぶ」だけで音が出るようにしています。

/** 効果音を鳴らせる状態かどうかを調べます。 */
function canPlay(context: AudioContext) {
  return context.state === 'running';
}

/** 打鍵音。正しい入力は軽いクリック、ミスは低いブザーです。 */
export function playKeySound(context: AudioContext, miss: boolean) {
  if (!canPlay(context)) return;

  const start = context.currentTime;
  const length = miss ? 0.14 : 0.027;
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = miss ? 'square' : 'triangle';
  oscillator.frequency.setValueAtTime(miss ? 275 : 980, start);
  // ミスは二段に下がる短いブザー。正打の軽いクリックと聞き分けられます。
  if (miss) oscillator.frequency.setValueAtTime(185, start + 0.065);
  oscillator.frequency.exponentialRampToValueAtTime(miss ? 105 : 310, start + length);

  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(miss ? 0.038 : 0.055, start + 0.002);
  if (miss) gain.gain.setValueAtTime(0.032, start + 0.085);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.onended = () => {
    oscillator.disconnect();
    gain.disconnect();
  };
  oscillator.start(start);
  oscillator.stop(start + length);
}

/** 時間延長の合図。短い立ち上がりと長めの余韻で、打鍵音と区別します。 */
export function playTimeBonusSound(context: AudioContext) {
  if (!canPlay(context)) return;

  const start = context.currentTime;
  const tone = context.createOscillator();
  const gain = context.createGain();

  tone.type = 'sine';
  tone.frequency.setValueAtTime(880, start);
  tone.frequency.setValueAtTime(1320, start + 0.075);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.1, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.48);

  tone.connect(gain);
  gain.connect(context.destination);
  tone.onended = () => {
    tone.disconnect();
    gain.disconnect();
  };
  tone.start(start);
  tone.stop(start + 0.5);
}

// --- BGM ------------------------------------------------------------------

/** このゲーム用の8小節。1ステップは8分音符で、0 は休符です。 */
const bgmPhrases = [
  [69, 0, 76, 0, 0, 71, 74, 0], [0, 69, 0, 64, 66, 0, 0, 0],
  [71, 74, 0, 0, 78, 0, 76, 0], [0, 0, 69, 0, 71, 66, 0, 0],
  [74, 0, 0, 69, 0, 76, 78, 0], [0, 71, 74, 0, 0, 66, 0, 0],
  [69, 0, 76, 78, 0, 0, 74, 0], [71, 0, 0, 66, 0, 64, 0, 0],
];

/** BGM のベース音（1小節に1音）。 */
const bgmBass = [50, 54, 55, 52, 50, 55, 54, 52];

/** 撥弦（はつげん）の響きを作ります。 */
function pluck(context: AudioContext, bus: GainNode, note: number, at: number, strength: number) {
  const hz = 440 * 2 ** ((note - 69) / 12);
  // 基音を長めに、上の倍音を短く減衰させて琴の響きに近づけます。
  for (const [ratio, level, decay] of [[1, 1, 1.1], [2, 0.38, 0.44], [3, 0.2, 0.23]]) {
    const tone = context.createOscillator();
    const envelope = context.createGain();
    tone.frequency.value = hz * ratio;
    envelope.gain.setValueAtTime(0.00001, at);
    envelope.gain.linearRampToValueAtTime(strength * level, at + 0.009);
    envelope.gain.exponentialRampToValueAtTime(0.00001, at + decay);
    tone.connect(envelope);
    envelope.connect(bus);
    tone.onended = () => {
      tone.disconnect();
      envelope.disconnect();
    };
    tone.start(at);
    tone.stop(at + decay + 0.01);
  }
}

/**
 * BGM を開始します。戻り値は停止用の関数です。
 * 音は少し先の時間に予約し、途切れないようにしています。
 */
export function startKotoLoop(context: AudioContext) {
  const bus = context.createGain();
  bus.gain.value = 0.19;
  bus.connect(context.destination);

  const stepTime = 60 / 88 / 2;
  let step = 0;
  let nextTime = context.currentTime + 0.05;

  function schedule() {
    const now = context.currentTime;
    if (!canPlay(context)) return;
    // タブ復帰時に、過ぎた音をまとめて再生しないようにします。
    if (nextTime < now) nextTime = now + 0.02;

    while (nextTime < now + 0.15) {
      const bar = Math.floor(step / 8);
      const beat = step % 8;
      if (beat === 0) pluck(context, bus, bgmBass[bar], nextTime, 0.07);
      const note = bgmPhrases[bar][beat];
      if (note) pluck(context, bus, note, nextTime, 0.12);
      nextTime += stepTime;
      step = (step + 1) % 64;
    }
  }

  schedule();
  const timer = window.setInterval(schedule, 60);

  return () => {
    window.clearInterval(timer);
    bus.gain.setTargetAtTime(0, context.currentTime, 0.009);
    window.setTimeout(() => bus.disconnect(), 70);
  };
}

// --- 応援の音声 -----------------------------------------------------------

/** 応援の掛け声を読み上げます。 */
export function cheer(text: string) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;

  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = 'ja-JP';
  speech.rate = 1.12;
  speech.volume = 0.8;
  // 新しい掛け声を優先し、前の掛け声をキューにためません。
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(speech);
}

/** 応援の掛け声を止めます。 */
export function stopCheer() {
  window.speechSynthesis?.cancel();
}
