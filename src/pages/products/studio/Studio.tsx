import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Input, Modal, Pagination, Segmented } from "../../../ui";
import { adminApi, vendorApi, type Product } from "../../../api/admin";
import { QueryView } from "../../../components/ui";
import { garments } from "../fashion";
import { placeProduct, suggestedGarment, type Assignment, type ModelGender, type Outfit, type Slot } from "./outfit";
import Preview from "./Preview";

const dragType = "application/x-mogo-product";
const slots: Slot[] = ["top", "bottom"];

export default function Studio({ vendor, close, edit }: { vendor: boolean; close: () => void; edit: (assignment: Assignment) => void }) {
  const [search, setSearch] = useState("");
  const term = useDeferredValue(search);
  const [page, setPage] = useState(1);
  const [gender, setGender] = useState<ModelGender>("female");
  const [outfit, setOutfit] = useState<Outfit>({});
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [over, setOver] = useState(false);
  const params = { department: "products", page, limit: 8, sort: "updated", ...(term ? { search: term } : {}) };
  const query = useQuery({ queryKey: ["products", vendor, params], queryFn: () => (vendor ? vendorApi : adminApi).products.list(params) });
  const garment = (product: Product) => choices[product.id] ?? suggestedGarment(product);
  const wear = (product: Product) => {
    const kind = garment(product);
    if (!kind || !product.images.length) return;
    setOutfit(prev => placeProduct(prev, product, kind));
  };
  return <Modal open width={940} title="Fashion studio" onCancel={close} footer={null}>
    <div className="studio-layout">
      <div className="studio-catalog">
        <Input placeholder="Find products or brands" aria-label="Find products" allowClear value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
        <p>Pick a garment type, then drag a product onto the model or tap Wear.</p>
        <QueryView query={query} label="products">
          <div className="studio-list">
            {query.data?.items.map(product => {
              const kind = garment(product);
              const ready = !!kind && !!product.images.length;
              return <div key={product.id} className="studio-product" draggable={ready}
                onDragStart={e => { if (!ready) return e.preventDefault(); e.dataTransfer.setData(dragType, product.id); e.dataTransfer.effectAllowed = "copy"; }}>
                {product.images[0] ? <img draggable={false} src={product.images[0].url} alt="" /> : <small>No photo</small>}
                <div><strong>{product.name}</strong>
                  <select aria-label={"Garment for " + product.name} value={kind} onChange={e => setChoices({ ...choices, [product.id]: e.target.value })}>
                    <option value="">Choose type</option>{garments.map(g => <option key={g}>{g}</option>)}
                  </select>
                </div>
                <Button size="small" disabled={!ready} onClick={() => wear(product)}>Wear</Button>
              </div>;
            })}
            {!query.data?.items.length && <p>No matching products.</p>}
          </div>
          <Pagination current={page} pageSize={8} total={query.data?.total} onChange={setPage} hideOnSinglePage size="small" />
        </QueryView>
      </div>
      <div className={"studio-target" + (over ? " is-over" : "")}
        onDragOver={e => { if (e.dataTransfer.types.includes(dragType)) { e.preventDefault(); setOver(true); } }}
        onDragLeave={e => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setOver(false); }}
        onDrop={e => {
          e.preventDefault(); setOver(false);
          const product = query.data?.items.find(p => p.id === e.dataTransfer.getData(dragType));
          if (product) wear(product);
        }}>
        <Segmented<ModelGender> block options={[{ label: "Female", value: "female" }, { label: "Male", value: "male" }]} value={gender} onChange={setGender} />
        <Preview gender={gender} top={outfit.top} bottom={outfit.bottom} />
        <div aria-live="polite">
          {slots.map(slot => {
            const item = outfit[slot];
            return <div className="studio-slot" key={slot}>
              <strong>{slot === "top" ? "Top" : "Bottom"}</strong>
              <span>{item?.product.name ?? "Drop a product here"}</span>
              {item && <>
                {vendor && item.product.status !== "archived" && <Button size="small" type="primary" onClick={() => edit({ id: item.product.id, garment: item.garment, model: gender === "male" ? "Male" : "Female" })}>Set model</Button>}
                <Button size="small" onClick={() => setOutfit({ ...outfit, [slot]: undefined })}>Remove</Button>
              </>}
            </div>;
          })}
        </div>
        <p>{vendor ? "Set model opens the product editor. Save the listing to keep your choice." : "Preview only. Model choices here do not change the seller’s listing."}</p>
      </div>
    </div>
  </Modal>;
}
