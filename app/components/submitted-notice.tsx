"use client";

import { useEffect } from "react";

export function SubmittedNotice() {
  useEffect(() => {
    // 再読込・ブックマーク・戻る操作でバナーが再表示されないよう、
    // 表示と同時にURLから submitted=1 を取り除く。
    window.history.replaceState(window.history.state, "", "/history");
  }, []);

  return (
    <p className="page-message" role="status">
      欠席届を提出しました。
    </p>
  );
}
