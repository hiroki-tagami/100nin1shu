// 「いま何人が参加しているか」を扱うフックです。
//
// 仕組みはとても単純です。
//   1. このブラウザーに固有のIDを用意する（同じ人が二重に数えられないように）
//   2. 一定間隔で「まだ遊んでいます」とサーバーへ伝える
//   3. その応答に入っている人数を画面に出す
//
// ID は localStorage に残すので、リロードしても同じ人として数えられます。
// ページを開くたびに作り直すと、リロードのたびに人数が増えてしまいます。
//
// サーバー側は「最後の通信から60秒以内の人」だけを参加中として数えます。
// そのため、タブを閉じれば自然と人数から外れます。

import { useEffect, useState } from 'react';
import { loadClientId } from './local-store';
import { fetchPresence } from './ranking-client';

/** 何秒ごとに「参加中」を伝えるか。 */
const heartbeatMs = 20_000;

/** 新しいブラウザーIDを作ります（保存できたときだけ、次回以降も使い回します）。 */
function createClientId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
}

/**
 * 参加中の人数を返します。
 * 取得できるまでは null です（画面には「—人」と出します）。
 */
export function usePresence() {
  /**
   * このブラウザーのID。再描画のたびに作り直さないよう state で1回だけ用意します。
   * localStorage に保存したIDを使うので、リロードしても同じ人として数えられます。
   */
  const [clientId] = useState(() => loadClientId(createClientId));
  /** いま参加している人数。 */
  const [online, setOnline] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    /** サーバーへ「参加中」を伝え、最新の人数を受け取ります。 */
    async function beat() {
      try {
        const count = await fetchPresence(clientId);
        if (active) setOnline(count);
      } catch {
        // 一時的に通信できなくても、次回の通信で回復します。
      }
    }

    // 開いた直後に1回伝え、その後は一定間隔で伝えます。
    void beat();
    const timer = window.setInterval(() => void beat(), heartbeatMs);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [clientId]);

  return online;
}
