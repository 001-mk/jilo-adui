import { useState } from "react";
import { Button, Segmented, Form, Input, InputNumber, Switch, Tag } from "../../ui";
import type { Product } from "../../api/admin";
import { emptyFashion, fashionIssue, garmentSizes, garments, measures, readFashion, upper, views, type Fashion } from "./fashion";
import Preview from "./studio/Preview";
import { assignView, previewPiece, type ModelGender } from "./studio/outfit";
import "./fashion.css";

function Choice({ label, options, value, change }: { label: string; options: string[]; value?: string; change: (s: string) => void }) {
  return <label>{label}<select value={value ?? ""} onChange={e => change(e.target.value)}>
    <option value="">Choose…</option>{options.map(s => <option key={s}>{s}</option>)}
  </select></label>;
}

function ListingPreview({ f, images }: { f: Fashion; images: string[] }) {
  const [show, setShow] = useState(false);
  const [gender, setGender] = useState<ModelGender>("female");
  const piece = previewPiece(f, images);
  const toggle = !f.model || f.model === "Unisex";
  return <div>
    <Button onClick={() => setShow(!show)} aria-expanded={show}>{show ? "Hide preview" : "Preview on 3D model"}</Button>
    {show && <>
      {toggle && <Segmented<ModelGender> options={[{ label: "Female", value: "female" }, { label: "Male", value: "male" }]} value={gender} onChange={setGender} />}
      <Preview gender={toggle ? gender : f.model === "Male" ? "male" : "female"}
        top={upper(f.garment) ? piece : undefined} bottom={upper(f.garment) ? undefined : piece} />
    </>}
  </div>;
}

export function FashionDetails({ value, onChange }: { value?: Fashion; onChange?: (v: Fashion) => void }) {
  const images = Form.useWatch<string[]>("images") ?? [];
  const sizes = garmentSizes(Form.useWatch("variants"));
  const f = value ?? emptyFashion();
  const patch = (next: Partial<Fashion>) => onChange?.({ ...f, ...next });
  const issue = fashionIssue(f, images, sizes);
  const assign = (url: string, view: string) => patch({ photos: assignView(f.photos, url, view) });
  const removed = Object.keys(f.sizes).filter(size => !sizes.includes(size));
  return <section className="fashion-panel">
    <header><strong>Fashion studio</strong>
      <Switch aria-label="Include garment details" checked={!!f.garment} onChange={on => patch({ garment: on ? garments[0] : "" })} />
    </header>
    {!f.garment ? <p>Optional for adult T-shirts, shirts, jeans and trousers. Add photo views and garment measurements for review.</p> : <>
      <div className="fashion-fields">
        <Choice label="Garment" options={garments} value={f.garment} change={garment => patch({ garment })} />
        <Choice label="Model" options={["Female", "Male", "Unisex"]} value={f.model} change={model => patch({ model })} />
        <Choice label="Fit" options={["Slim", "Regular", "Relaxed", "Oversized"]} value={f.fit} change={fit => patch({ fit })} />
        <label>Fabric<Input value={f.fabric} maxLength={100} placeholder="Cotton" onChange={e => patch({ fabric: e.target.value })} /></label>
        <label>Fabric weight (GSM)<InputNumber value={f.gsm} min={1} precision={0} onChange={gsm => patch({ gsm })} /></label>
        <label>Pattern<Input value={f.pattern} maxLength={100} placeholder="Plain" onChange={e => patch({ pattern: e.target.value })} /></label>
        {upper(f.garment) && <Choice label="Sleeve" options={["Sleeveless", "Short", "Three-quarter", "Long"]} value={f.sleeve} change={sleeve => patch({ sleeve })} />}
      </div>
      <strong>Photo views</strong>
      <p>Upload a front and a back view above. Use a plain background and even light. Side views and a fabric close-up help reviewers.</p>
      <div className="fashion-photos">{images.map((url, i) => <div key={url}>
        <img src={url} alt={`Gallery photo ${i + 1}`} draggable onDragStart={e => e.dataTransfer.setData("application/x-gallery-index", String(i))} />
        <Choice label={`Photo ${i + 1}`} options={views} value={f.photos[url] ?? "Detail"} change={view => assign(url, view || "Detail")} />
      </div>)}</div>
      {!!images.length && <>
        <div className="fashion-targets">{["Front", "Back"].map(view => {
          const index = images.findIndex(url => f.photos[url] === view);
          return <div key={view} className="studio-view"
            onDragOver={e => { if (e.dataTransfer.types.includes("application/x-gallery-index")) { e.preventDefault(); e.currentTarget.classList.add("is-over"); } }}
            onDragLeave={e => e.currentTarget.classList.remove("is-over")}
            onDrop={e => {
              e.preventDefault();
              e.currentTarget.classList.remove("is-over");
              const id = e.dataTransfer.getData("application/x-gallery-index");
              if (/^\d+$/.test(id) && images[Number(id)]) assign(images[Number(id)], view);
            }}>
            {view} · {index < 0 ? "Drop a photo" : "Photo " + (index + 1)}
          </div>;
        })}</div>
        <ListingPreview f={f} images={images} />
      </>}
      <strong>Garment measurements (cm)</strong>
      <p>Use the Size option in step 4 for separate rows. Enter full circumferences for chest, waist and hip. These measurements describe the garment and do not predict fit.</p>
      {removed.length > 0 && <p role="alert">Only active sizes are saved. Measurements for {removed.join(", ")} will be omitted.</p>}
      {sizes.map(size => <fieldset key={size}><legend>{size}</legend><div className="fashion-fields">
        {measures(f.garment).map(d => <label key={d}>{d}<InputNumber aria-label={size + " " + d} value={f.sizes[size]?.[d]} precision={1}
          onChange={n => patch({ sizes: { ...f.sizes, [size]: { ...f.sizes[size], [d]: n } } })} /></label>)}
      </div></fieldset>)}
      <p role="status">{issue ? issue + " You can save an incomplete draft." : "Garment details ready for product review."}</p>
    </>}
  </section>;
}

export function FashionReview({ product }: { product: Product }) {
  const images = product.images.map(i => i.url);
  const f = readFashion(product.specs, images);
  if (!f.garment) return null;
  const issue = fashionIssue(f, images, garmentSizes(product.variants));
  return <section className="fashion-panel">
    <header><strong>{f.garment} · Garment review</strong><Tag color={issue ? "orange" : "green"}>{issue ? "Incomplete" : "Details supplied"}</Tag></header>
    <p>{[f.model, f.fit && f.fit + " fit", f.fabric, f.gsm && f.gsm + " GSM", f.pattern, f.sleeve && f.sleeve + " sleeve"].filter(Boolean).join(" · ")}</p>
    <div className="fashion-photos">{images.map(url => <div key={url}><img src={url} alt={f.photos[url]} />{f.photos[url]}</div>)}</div>
    <ListingPreview f={f} images={images} />
    {Object.entries(f.sizes).map(([size, row]) => <p key={size}><strong>{size}</strong> · {Object.entries(row).map(([k, n]) => k + " " + n + " cm").join(" · ")}</p>)}
    {issue && <p>{issue}</p>}
  </section>;
}
