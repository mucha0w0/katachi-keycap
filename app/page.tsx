"use client";

import dynamic from "next/dynamic";

const App = dynamic(() => import("@/components/App"), {
  ssr: false,
  loading: () => (
    <div className="grid h-dvh place-items-center bg-[#12110e] text-[#f4efe6]">
      <p className="text-sm tracking-[0.28em]">カタチを起こしています</p>
    </div>
  ),
});

export default function Page() {
  return <App />;
}
