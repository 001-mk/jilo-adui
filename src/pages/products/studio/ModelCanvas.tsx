import { useEffect, useRef, useState } from "react";
import { AmbientLight, DirectionalLight, PerspectiveCamera, Scene, WebGLRenderer, type Group } from "three";
import { buildFigure, disposeFigure, loadBody } from "./model";
import type { ModelGender, Piece } from "./outfit";

interface World { scene: Scene; render: () => void; figure?: Group }

export default function ModelCanvas({ gender, top, bottom, angle, zoom, fallback }: {
  gender: ModelGender; top?: Piece; bottom?: Piece; angle: number; zoom: number; fallback: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<World | null>(null);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const el = host.current!;
    let renderer: WebGLRenderer;
    try { renderer = new WebGLRenderer({ antialias: true, alpha: true }); }
    catch { fallback(); return; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    const scene = new Scene();
    const camera = new PerspectiveCamera(30, 1, 0.05, 30);
    camera.position.set(0, 0.94, 3.95);
    const key = new DirectionalLight(0xffffff, 2);
    key.position.set(2, 4, 4);
    const rim = new DirectionalLight(0xd9e7ff, 1.6);
    rim.position.set(-3, 3, -2);
    scene.add(key, rim, new AmbientLight(0xffffff, 1.65));
    const render = () => renderer.render(scene, camera);
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.position.z = Math.max(3.95, 2.6 / camera.aspect);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      render();
    };
    world.current = { scene, render };
    el.appendChild(renderer.domElement);
    renderer.domElement.addEventListener("webglcontextlost", fallback);
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    return () => {
      observer.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", fallback);
      renderer.domElement.remove();
      renderer.dispose();
      world.current = null;
    };
  }, [fallback]);

  const rotation = angle * Math.PI / 180;
  useEffect(() => {
    const w = world.current;
    if (!w) return;
    w.scene.rotation.y = rotation;
    w.scene.scale.setScalar(zoom);
    w.scene.position.y = 0.94 * (1 - zoom);
    w.render();
  }, [rotation, zoom]);

  useEffect(() => {
    const w = world.current;
    if (!w) return;
    let cancelled = false;
    setStatus("Loading mannequin…");
    loadBody(gender).then(body => {
      if (cancelled) return;
      setStatus("");
      w.figure = buildFigure(body, top, bottom, w.render, () => setStatus("Photo unavailable in 3D. Showing a neutral fabric."));
      w.scene.add(w.figure);
      w.render();
    }).catch(() => { if (!cancelled) fallback(); });
    return () => {
      cancelled = true;
      if (w.figure) {
        w.scene.remove(w.figure);
        disposeFigure(w.figure);
        w.figure = undefined;
      }
    };
  }, [gender, top, bottom, fallback]);

  return <><div className="studio-canvas" ref={host} />{status && <span className="studio-status">{status}</span>}</>;
}
