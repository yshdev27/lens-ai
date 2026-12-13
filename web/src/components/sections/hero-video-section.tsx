"use client";
import { useState } from "react";
import { Play } from "lucide-react";
import Image from "next/image";
export function HeroVideoSection() {
  const [playing, start] = useState(false);
  return (
    <div id="demo" className="relative px-6 mt-10">
      <div className="p-2 md:p-3 rounded-2xl border bg-background/70 shadow-xl">
        {playing ? (
          <video
            autoPlay
            controls
            playsInline
            aria-label="Captioned Lens walkthrough in local excerpt mode"
            className="aspect-[1280/900] w-full bg-black rounded-xl"
            src="/demo.mp4"
          />
        ) : (
          <button
            className="block relative overflow-hidden rounded-xl group w-full"
            onClick={() => start(true)}
            aria-label="Play Lens demo"
          >
            <Image
              priority
              src="/answer.png"
              width={1280}
              height={800}
              alt="Lens showing a refund policy excerpt and its page number"
              className="w-full"
            />
            <span className="absolute inset-0 flex items-center justify-center bg-black/[0.03]">
              <span className="flex items-center gap-2 bg-secondary text-white rounded-full shadow-lg px-5 py-3 group-hover:scale-105 transition-transform text-sm">
                <Play size={16} fill="currentColor" />
                Watch demo · 0:49
              </span>
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
