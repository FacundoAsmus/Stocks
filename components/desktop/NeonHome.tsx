"use client";

import { useEffect, useState } from "react";

const title = "Learn Wallstreet";
const subtitle = "Follow the numbers. Understand the story.";
const detail = "Neon brings market data, company research, and AI into focus.";
const images = [
  "/images/1104533.webp",
  "/images/177840.webp",
  "/images/IMG-1232.webp",
  "/images/New-York-Stock-Exchange---panoramio-2.webp",
  "/images/pexels-ira-d-k-653926-38963892.webp",
  "/images/pexels-maxime-levrel-874047-6431300.webp",
  "/images/pexels-photo-33471680.webp",
  "/images/pexels-vlada-karpovich-4451945.webp",
  "/images/photo-1483129804960-cb1964499894.webp",
  "/images/wall-street-0rcpvb3hcef4ry3r.webp",
];
const imageTreatment = "linear-gradient(90deg, rgb(0 0 0 / 0.12), rgb(0 0 0 / 0.18) 46%, rgb(0 0 0 / 0.66)), linear-gradient(0deg, rgb(0 0 0 / 0.58), transparent 62%)";

function FallingLetters({ text, startDelay }: { text: string; startDelay: number }) {
  return (
    <span aria-label={text}>
      {Array.from(text).map((letter, index) => (
        <span
          key={`${letter}-${index}`}
          aria-hidden="true"
          className="neon-home-letter"
          style={{ animationDelay: `${startDelay + index * 9}ms` }}
        >
          {letter === " " ? "\u00a0" : letter}
        </span>
      ))}
    </span>
  );
}

export function NeonHome() {
  const [activeImage, setActiveImage] = useState<number | null>(null);
  const [incomingImage, setIncomingImage] = useState<{ index: number; visible: boolean } | null>(null);

  useEffect(() => {
    let activeIndex = Math.floor(Math.random() * images.length);
    let rotationTimer: number;
    let fadeTimer: number;
    setActiveImage(activeIndex);
    const scheduleNextImage = () => {
      rotationTimer = window.setTimeout(() => {
        const offset = 1 + Math.floor(Math.random() * (images.length - 1));
        const nextIndex = (activeIndex + offset) % images.length;
        const preload = new window.Image();
        preload.onload = () => {
          setIncomingImage({ index: nextIndex, visible: false });
          requestAnimationFrame(() => setIncomingImage({ index: nextIndex, visible: true }));
          fadeTimer = window.setTimeout(() => {
            activeIndex = nextIndex;
            setActiveImage(nextIndex);
            setIncomingImage(null);
            scheduleNextImage();
          }, 900);
        };
        preload.onerror = () => {
          activeIndex = nextIndex;
          setActiveImage(nextIndex);
          scheduleNextImage();
        };
        preload.src = images[nextIndex];
      }, 12_000);
    };

    scheduleNextImage();
    return () => {
      window.clearTimeout(rotationTimer);
      window.clearTimeout(fadeTimer);
    };
  }, []);

  return (
    <section className="neon-home relative isolate min-h-[100svh] overflow-hidden bg-black text-white">
      {activeImage !== null && <div
        aria-hidden="true"
        className="neon-home-image absolute inset-0 -z-10 bg-cover bg-center"
        style={{
          backgroundImage: `${imageTreatment}, url('${images[activeImage]}')`,
        }}
      />}
      {incomingImage && <div
        aria-hidden="true"
        className="neon-home-image-crossfade absolute inset-0 -z-10 bg-cover bg-center"
        style={{
          opacity: incomingImage.visible ? 1 : 0,
          backgroundImage: `${imageTreatment}, url('${images[incomingImage.index]}')`,
        }}
      />}
      <div className="absolute inset-0 -z-[5] bg-[radial-gradient(ellipse_at_75%_80%,transparent_0%,rgb(0_0_0_/_0.16)_68%)]" aria-hidden="true" />
      <div className="absolute bottom-[clamp(1.5rem,4vh,3rem)] right-[clamp(1.5rem,7vw,8rem)] z-10 max-w-[min(62rem,84vw)] text-right">
        <h1 className="mb-4 text-[clamp(2.8rem,6.7vw,6.4rem)] font-semibold leading-[0.98] tracking-[-0.055em]">
          <FallingLetters text={title} startDelay={700} />
        </h1>
        <p className="mb-3 text-[clamp(1.25rem,2.25vw,2rem)] font-medium leading-tight tracking-[-0.025em]">
          <FallingLetters text={subtitle} startDelay={900} />
        </p>
        <p className="text-[clamp(1rem,1.35vw,1.25rem)] leading-relaxed text-white/75">
          <FallingLetters text={detail} startDelay={960} />
        </p>
      </div>
    </section>
  );
}
