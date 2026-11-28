"use client";

import dynamic from "next/dynamic";

const App = dynamic(() => import("@/components/App"), {
  ssr: false,
  loading: () => (
    <div className="grid h-dvh place-items-center bg-background text-muted">
      <p className="text-sm">読み込み中</p>
    </div>
  ),
});

export default function Page() {
  return <App />;
}
