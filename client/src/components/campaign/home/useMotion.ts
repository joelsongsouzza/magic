import { useEffect, useState } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

/** Whether the scene may animate (drifting mist, particles, the carousel): false when the system asks for reduced motion. */
export function useMotion(): boolean {
  const [animated, setAnimated] = useState(() => typeof window.matchMedia !== "function" || !window.matchMedia(QUERY).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(QUERY);
    const update = () => setAnimated(!media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return animated;
}
