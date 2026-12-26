import { lazy, Suspense, useMemo } from "react";

const JoditEditor = lazy(() => import("jodit-react"));

/** Jodit as a controlled form field; commits on blur to avoid re-rendering on every keystroke. The API sanitises the HTML. */
export default function RichText({ value, onChange, placeholder = "Write here…", height = 420, images = true }: { value?: string; onChange?: (html: string) => void; placeholder?: string; height?: number; images?: boolean }) {
  const config = useMemo(() => ({
    readonly: false, height, toolbarAdaptive: false, askBeforePasteHTML: false, uploader: { insertImageAsBase64URI: false },
    buttons: `bold,italic,underline,strikethrough,|,ul,ol,|,paragraph,|,link,${images ? "image," : ""}table,|,align,|,undo,redo,|,source`, placeholder,
  }), [height, images, placeholder]);
  return <Suspense fallback={<div role="status" style={{ minHeight: height }}>Loading editor…</div>}>
    <JoditEditor value={value ?? ""} config={config} onBlur={(html) => onChange?.(html)} />
  </Suspense>;
}
