import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

export type HeroThemeId = "cyberpunk" | "manga" | "fantasy";

interface ThemeConfig {
  id: HeroThemeId;
  label: string;
  slides: Array<{ src: string; alt: string }>;
  fallbackGradient: string;
}

export const HERO_THEMES: Record<HeroThemeId, ThemeConfig> = {
  cyberpunk: {
    id: "cyberpunk",
    label: "Cyberpunk Anime",
    slides: [
      {
        src: "/src/assets/images/cyberpunk_anime_rain_1795872470167.jpg",
        alt: "Rua chuvosa em anime cyberpunk com reflexos neon",
      },
      {
        src: "/src/assets/images/cyberpunk_futuristic_library_1795872470309.jpg",
        alt: "Biblioteca cibernética futurista iluminada em ciano",
      },
    ],
    fallbackGradient:
      "radial-gradient(circle at 30% 25%, rgba(6,182,212,0.28), rgba(168,85,247,0.16) 45%, #05070D 100%)",
  },
  manga: {
    id: "manga",
    label: "Mangá P&B",
    slides: [
      {
        src: "/src/assets/images/manga_bw_action_1795872470895.jpg",
        alt: "Cena de ação em mangá preto e branco com linhas cinéticas",
      },
      {
        src: "/src/assets/images/manga_bw_city_1795872471932.jpg",
        alt: "Paisagem urbana noturna em mangá japonês monocromático",
      },
    ],
    fallbackGradient:
      "radial-gradient(circle at 50% 40%, rgba(244,244,245,0.18), rgba(63,63,70,0.16) 45%, #060608 100%)",
  },
  fantasy: {
    id: "fantasy",
    label: "Fantasia / RPG",
    slides: [
      {
        src: "/src/assets/images/fantasy_rpg_tome_1795872471598.jpg",
        alt: "Grande biblioteca arcana de fantasia RPG à luz de velas",
      },
      {
        src: "/src/assets/images/fantasy_rpg_sanctuary_1795872472428.jpg",
        alt: "Santuário de pedra com runas douradas e brasas flutuantes",
      },
    ],
    fallbackGradient:
      "radial-gradient(circle at 40% 35%, rgba(245,158,11,0.25), rgba(180,83,9,0.14) 45%, #090605 100%)",
  },
};

interface AnimatedHeroBackgroundProps {
  theme: HeroThemeId;
}

export const AnimatedHeroBackground: React.FC<AnimatedHeroBackgroundProps> = ({
  theme,
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [slideIndex, setSlideIndex] = useState(0);
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const activeTheme = HERO_THEMES[theme];
  const slides = activeTheme.slides;
  const activeSlide = slides[slideIndex % slides.length];

  // Reset slide index when theme switches
  useEffect(() => {
    setSlideIndex(0);
  }, [theme]);

  // 6-second smooth crossfade carousel across themed scenes
  useEffect(() => {
    if (prefersReducedMotion || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, slides.length]);

  // Dynamic 60fps Canvas atmospheric motion layer (rain, manga speed lines, or RPG embers)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    interface Particle {
      x: number;
      y: number;
      len: number;
      speed: number;
      alpha: number;
      size: number;
      hue: string;
    }

    const count = theme === "cyberpunk" ? 68 : theme === "manga" ? 42 : 48;
    const particles: Particle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      len: theme === "cyberpunk" ? 18 + Math.random() * 26 : 60 + Math.random() * 140,
      speed:
        theme === "cyberpunk"
          ? 7 + Math.random() * 6
          : theme === "manga"
            ? 8 + Math.random() * 10
            : 0.6 + Math.random() * 1.4,
      alpha: 0.16 + Math.random() * 0.36,
      size: 1.2 + Math.random() * 2.4,
      hue:
        theme === "cyberpunk"
          ? i % 4 === 0
            ? "#E879F9"
            : "#22D3EE"
          : theme === "manga"
            ? "#F4F4F5"
            : i % 3 === 0
              ? "#FDE047"
              : "#FB923C",
    }));

    let rafId = 0;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      if (theme === "cyberpunk") {
        // Diagonal neon anime rain streaks
        for (const p of particles) {
          ctx.save();
          ctx.strokeStyle = p.hue;
          ctx.globalAlpha = p.alpha;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 4, p.y + p.len);
          ctx.stroke();
          ctx.restore();

          if (!prefersReducedMotion) {
            p.x -= 1.4;
            p.y += p.speed;
            if (p.y > height + 40 || p.x < -20) {
              p.y = -30 - Math.random() * 80;
              p.x = Math.random() * (width + 60);
            }
          }
        }
      } else if (theme === "manga") {
        // Dynamic B&W manga speed streaks & ink motes
        for (const p of particles) {
          ctx.save();
          ctx.strokeStyle = p.hue;
          ctx.globalAlpha = p.alpha * 0.55;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.len, p.y - p.len * 0.25);
          ctx.stroke();
          ctx.restore();

          if (!prefersReducedMotion) {
            p.x -= p.speed;
            p.y += p.speed * 0.25;
            if (p.x + p.len < -40 || p.y > height + 40) {
              p.x = width + Math.random() * 140;
              p.y = Math.random() * height;
            }
          }
        }
      } else {
        // Warm RPG arcane dust & embers rising gently
        for (const p of particles) {
          ctx.save();
          ctx.fillStyle = p.hue;
          ctx.globalAlpha = p.alpha;
          ctx.shadowBlur = 10;
          ctx.shadowColor = p.hue;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (!prefersReducedMotion) {
            p.y -= p.speed;
            p.x += Math.sin(p.y * 0.02) * 0.45;
            if (p.y < -20) {
              p.y = height + 20;
              p.x = Math.random() * width;
            }
          }
        }
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [theme, prefersReducedMotion]);

  return (
    <div
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none"
      aria-hidden="true"
    >
      {/* Fallback rich gradient always present beneath */}
      <div
        className="absolute inset-0 transition-all duration-700"
        style={{ background: activeTheme.fallbackGradient }}
      />

      {/* 6-second Crossfade Carousel with Slow Ken Burns Motion */}
      <AnimatePresence mode="sync">
        {!failedSrcs[activeSlide.src] && (
          <motion.div
            key={`${theme}-${activeSlide.src}`}
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{
              opacity: 1,
              scale: prefersReducedMotion ? 1.02 : [1.02, 1.09],
            }}
            exit={{ opacity: 0 }}
            transition={{
              opacity: { duration: 1.4, ease: "easeInOut" },
              scale: { duration: 7.5, ease: "linear" },
            }}
            className="absolute inset-0"
          >
            <img
              src={activeSlide.src}
              alt={activeSlide.alt}
              referrerPolicy="no-referrer"
              draggable={false}
              onError={() =>
                setFailedSrcs((prev) => ({ ...prev, [activeSlide.src]: true }))
              }
              className="w-full h-full object-cover block"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Live 60fps Canvas Atmospheric Layer (Neon Rain / Manga Speedlines / RPG Embers) */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Legibility Layer: Dark Vignette + Subtle Blur + Scanlines + Manga Halftone Texture */}
      <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px]" />
      <div className="absolute inset-0 bg-scanlines opacity-55" />
      <div className="absolute inset-0 bg-halftone-manga opacity-45" />
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at center, transparent 15%, rgba(0, 0, 0, 0.72) 100%)",
        }}
      />
    </div>
  );
};
