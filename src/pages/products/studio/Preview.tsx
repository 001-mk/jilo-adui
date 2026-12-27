import { lazy, Suspense, useCallback, useRef, useState } from "react";
import { Button } from "../../../ui";
import type { ModelGender, Piece } from "./outfit";
import "./studio.css";

const Canvas = lazy(() => import("./ModelCanvas"));

export default function Preview({ gender, top, bottom }: { gender: ModelGender; top?: Piece; bottom?: Piece }) {
  const [angle, turn] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [photos, setPhotos] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const fallback = useCallback(() => setUnavailable(true), []);
  const start = useRef<number | null>(null);
  const flat = unavailable || photos;
  const back = Math.cos(angle * Math.PI / 180) < 0;
  return <div className="studio-preview">
    <div className="studio-stage" role="img" aria-label={gender + " mannequin preview"}
      onPointerDown={e => {
        if (flat) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = e.clientX - angle;
      }}
      onPointerMove={e => { if (start.current != null) turn(e.clientX - start.current); }}
      onLostPointerCapture={() => { start.current = null; }}>
      {flat ? <div className="studio-flat">
        {[top, bottom].map((item, i) => {
          if (!item) return null;
          const url = back ? item.back : item.front;
          return url ? <img key={i} src={url} alt={item.garment} /> : <span key={i}>No {back ? "back" : "front"} photo</span>;
        })}
        {!top && !bottom && <span>Choose a product to preview</span>}
      </div> : <Suspense fallback={<span>Preparing 3D…</span>}>
        <Canvas gender={gender} top={top} bottom={bottom} angle={angle} zoom={zoom} fallback={fallback} />
      </Suspense>}
    </div>
    <div className="studio-controls">
      <Button size="small" onClick={() => turn(0)}>Front</Button>
      {!flat && <Button size="small" onClick={() => turn(90)}>Side</Button>}
      <Button size="small" onClick={() => turn(180)}>Back</Button>
      {!flat && <input aria-label="Zoom" type="range" min="1" max="1.85" step=".05" value={zoom} onChange={e => setZoom(Number(e.target.value))} />}
      {!unavailable && <Button size="small" onClick={() => setPhotos(!photos)}>{photos ? "3D" : "Photos"}</Button>}
    </div>
    {!flat && ((top && !top.back) || (bottom && !bottom.back)) && <p>Missing back photos use neutral fabric.</p>}
    <p>{unavailable ? "3D unavailable. Showing product photos." : flat ? "Original product photos" : "Drag to rotate. Photo projection is approximate and does not estimate fit."}</p>
  </div>;
}
