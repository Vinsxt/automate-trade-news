"use client";

import Image from "next/image";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "./ui/button";
import type { mountGlobe } from "./globe-scene";

type Globe = Awaited<ReturnType<typeof mountGlobe>>;

export function ExportGlobe({ children }: { children: ReactNode }) {
  const hero = useRef<HTMLElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const ocean = useRef<HTMLVideoElement>(null);
  const globe = useRef<Globe | null>(null);
  const scenePaused = useRef(false);
  const syncScene = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);
  const [oceanReady, setOceanReady] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const section = hero.current;
    const host = mount.current;
    const video = ocean.current;
    if (!section || !host || !video) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let globeVisible = false;
    let loading = false;
    let unavailable = false;
    let frame = 0;
    let lastFrame = 0;
    let oceanProgress = 0;
    let heroProgress = 0;

    const motionAllowed = () => !motion.matches && !scenePaused.current && !document.hidden;
    const queueMotion = () => {
      if (frame || !motionAllowed()) return;
      frame = window.requestAnimationFrame(now => {
        frame = 0;
        if (!motionAllowed()) return;
        const distance = Math.max(0, window.scrollY);
        const pageLength = document.documentElement.scrollHeight - window.innerHeight;
        const oceanTarget = Math.min(1, distance / Math.max(1, pageLength));
        const heroTarget = Math.min(1, distance / Math.max(1, section.offsetHeight * .72));
        const weight = 1 - Math.exp(-Math.min(lastFrame ? now - lastFrame : 16, 48) / 72);
        lastFrame = now;
        const approach = (value: number, target: number) =>
          Math.abs(target - value) < .001 ? target : value + (target - value) * weight;
        oceanProgress = approach(oceanProgress, oceanTarget);
        heroProgress = approach(heroProgress, heroTarget);
        video.style.setProperty("--ocean-progress", String(oceanProgress));
        section.style.setProperty("--hero-progress", String(heroProgress));
        globe.current?.setScrollProgress(heroProgress);

        if (Number.isFinite(video.duration) && !video.seeking) {
          const time = oceanProgress * Math.max(0, video.duration - 1 / 30);
          if (Math.abs(video.currentTime - time) > (time === 0 ? 0 : 1 / 45)) video.currentTime = time;
        }
        if (oceanProgress !== oceanTarget || heroProgress !== heroTarget) queueMotion();
        else lastFrame = 0;
      });
    };

    const sync = async () => {
      if (disposed) return;
      const active = motionAllowed();
      if (active) {
        if (!video.getAttribute("src")) video.src = "/trade/scroll-ocean.mp4";
        queueMotion();
      } else if (motion.matches && video.hasAttribute("src")) {
        video.style.removeProperty("--ocean-progress");
        section.style.removeProperty("--hero-progress");
        oceanProgress = heroProgress = lastFrame = 0;
        video.removeAttribute("src");
        video.load();
      }
      if (globe.current) {
        globe.current.setRunning(active && globeVisible && !unavailable);
        return;
      }
      if (!active || !globeVisible || loading || unavailable) return;
      loading = true;
      try {
        const { mountGlobe } = await import("./globe-scene");
        if (disposed) return;
        const instance = await mountGlobe(host, () => {
          unavailable = true;
          if (!disposed) setReady(false);
        });
        if (disposed) {
          instance.dispose();
          return;
        }
        globe.current = instance;
        setReady(!unavailable);
        void sync();
      } catch {
        // The poster remains visible on browsers without WebGL or the texture.
        unavailable = true;
      }
    };
    syncScene.current = () => { void sync(); };
    const observer = new IntersectionObserver(([entry]) => {
      globeVisible = entry.isIntersecting;
      void sync();
    });
    observer.observe(host);
    window.addEventListener("scroll", queueMotion, { passive: true });
    window.addEventListener("resize", queueMotion);
    video.addEventListener("loadedmetadata", queueMotion);
    video.addEventListener("seeked", queueMotion);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => {
      disposed = true;
      syncScene.current = null;
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queueMotion);
      window.removeEventListener("resize", queueMotion);
      video.removeEventListener("loadedmetadata", queueMotion);
      video.removeEventListener("seeked", queueMotion);
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
      globe.current?.dispose();
      globe.current = null;
    };
  }, []);

  return <>
    <div aria-hidden="true" className="landing-field pointer-events-none">
      <video ref={ocean} data-testid="scroll-ocean" muted playsInline preload="auto" tabIndex={-1}
        poster="/trade/scroll-ocean.webp" onLoadedData={() => setOceanReady(true)} onEmptied={() => setOceanReady(false)} />
    </div>
    <section ref={hero} className="landing-hero mx-auto w-full max-w-[1320px] px-5 sm:px-8 lg:px-12">
      {children}
      <div className="landing-globe">
        <div className="landing-globe-visual" aria-hidden="true">
          <div className={`landing-poster absolute inset-0 motion-reduce:opacity-100 ${ready ? "opacity-0" : "opacity-100"}`}>
            <Image src="/trade/globe-ocean-poster.webp" alt="" fill sizes="(min-width: 900px) 500px, (min-width: 450px) 340px, 80vw" className="object-contain" />
          </div>
          <div ref={mount} data-testid="globe-scene"
            className={`landing-globe-canvas absolute inset-0 motion-reduce:opacity-0 ${ready ? "opacity-100" : "opacity-0"}`} />
        </div>
        <div className="landing-map-key">
          <p className={`flex items-center gap-2 ${ready ? "motion-safe:hidden" : ""}`}><span aria-hidden="true" />Indonesia highlighted</p>
          {ready && <p className="flex items-center gap-2 motion-reduce:hidden"><span aria-hidden="true" />Illustrative shipping routes from Indonesia</p>}
          {(ready || oceanReady) && <Button type="button" variant="outline" size="icon"
            className="size-11 border-control text-ink motion-reduce:hidden"
            aria-label={paused ? "Resume scene motion" : "Pause scene motion"}
            onClick={() => {
              scenePaused.current = !scenePaused.current;
              setPaused(scenePaused.current);
              syncScene.current?.();
            }}>
            {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </Button>}
        </div>
      </div>
    </section>
  </>;
}
