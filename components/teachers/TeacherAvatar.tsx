"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mouth } from "@/lib/voice/mouth";
import { Orb } from "@/components/ui/Orb";
import type { CastId } from "@/lib/cast";
import { createRobot } from "./character";
import { createHuman } from "./humans";
import type { BoardSide, Character, Mood } from "./rig";

/** The 3D teacher on a transparent canvas that fills its box. Falls back to the orb without WebGL. */
export default function TeacherAvatar({
  who,
  color,
  sign,
  mood,
  pointing = false,
  board = "right",
}: {
  who: CastId;
  color: string;
  sign: string;
  mood: Mood;
  pointing?: boolean;
  board?: BoardSide;
}) {
  const box = useRef<HTMLDivElement>(null);
  const state = useRef({ mood, pointing, board });
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    state.current = { mood, pointing, board };
  }, [mood, pointing, board]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only known once the browser refuses WebGL
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.domElement.className = "avatar-canvas";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight("#fff4e0", 1.9);
    key.position.set(-2.5, 4, 5);
    const rim = new THREE.DirectionalLight("#a5b4fc", 1.1);
    rim.position.set(3, 2.5, -3);
    scene.add(key, rim);
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 40);

    let character: Character | null = null;
    let stopped = false;
    // The chest sign needs the page's own font.
    void (document.fonts?.load('900 100px "Vazirmatn Variable"', sign) ?? Promise.resolve())
      .catch(() => {})
      .then(() => {
        if (stopped) return;
        character = who === "robot" ? createRobot(color, sign) : createHuman(who, color, sign);
        scene.add(character.root);
        fit();
      });

    const fit = () => {
      const w = Math.max(1, el.clientWidth);
      const h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Always show the whole character; beside a board, leave room for the arm that points at it.
      const beside = state.current.board === "right";
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const tall = (character?.height ?? 2.62) + 0.14;
      const distance = Math.max(tall / 2 / half, ((beside ? 0.955 : 0.745) * tall) / 2 / half / camera.aspect);
      const x = beside ? 0.137 * tall : 0;
      camera.position.set(x, tall * 0.545, distance + 0.5);
      camera.lookAt(x, tall * 0.462, 0);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    fit();

    const look = { x: 0, y: 0 };
    let lookAt = 0;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      look.x = THREE.MathUtils.clamp((e.clientX - (r.left + r.width / 2)) / 500, -1, 1);
      look.y = THREE.MathUtils.clamp(-(e.clientY - (r.top + r.height * 0.3)) / 420, -1, 1);
      lookAt = performance.now();
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    // 30 pictures a second are enough, and save the phone's battery.
    let last = 0;
    renderer.setAnimationLoop((now) => {
      if (document.hidden || now - last < 30) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (now - lookAt > 2500) {
        look.x *= 0.94;
        look.y *= 0.94;
      }
      character?.update({ t: now / 1000, dt, mouth: mouth.level(now), look, calm: calm.matches, ...state.current });
      renderer.render(scene, camera);
    });

    return () => {
      stopped = true;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      window.removeEventListener("pointermove", onMove);
      character?.dispose();
      env.dispose();
      room.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [who, color, sign, board]);

  return (
    <div ref={box} className="avatar" role="img" aria-label="معلم سه‌بعدی">
      {failed && <Orb size={88} busy={mood === "speaking" || mood === "thinking"} />}
    </div>
  );
}
