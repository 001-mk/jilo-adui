# Fashion Studio development architecture

## Launch decisions

Use stylized adult female and male models. Start with T-shirts, shirts, jeans and trousers. Use the existing viewer for product visualization. Start production garment generation with artist-prepared templates and photo textures. Trial multi-view reconstruction separately for unsupported cuts. Publish reconstructed assets only after human review.

The draft explicitly selects the stylized doll. The hybrid pipeline and launch categories follow its recommendation and are reversible choices. Keep kids, traditional garments, customer photo uploads and cloth simulation outside the first pilot. The viewer illustrates appearance. A size chart describes the garment and cannot guarantee personal fit.

## What already works

| Area | Current implementation | Next change |
| --- | --- | --- |
| Seller Hub | React, Vite, TypeScript and the shared UI kit. Products already have a gallery, category attributes and SKU options. | Use the optional Fashion studio section in the product editor for garment details, image views and measurements. |
| Moderation | The product drawer shows garment details, photos and incomplete fields. Existing approval applies to the listing. | Add separate asset review once versioned assets exist. |
| Storefront | Next.js and Three.js load two adult GLBs from `frontend/public/models`. The current viewer fits geometry to the body, uses photo textures where possible and offers a 2D fallback. | Read approved assets by variant, size and body profile. Keep the existing fallback when a compatible asset is unavailable. |
| Outfit and cart | `frontend/src/lib/outfit.ts` infers slots and stores selections locally. `FittingRoom.tsx` adds chosen variants individually. | Reconcile slot choices with approved metadata. Handle partial cart success and revalidate price and availability. |
| Catalog | NestJS, PostgreSQL, TypeORM, R2 and the existing vendor product API. | Add TypeORM migrations for garment jobs and versions. Keep the existing catalog, identity, roles, storage and orders. |
| AI | The seller listing assistant drafts text. | Garment inference, fitting, GLB generation, job status and asset approval need new services. |

## Seller and reviewer workflow available now

1. In **Products → New product** or **Edit product**, select the category and upload the product gallery in step 3. The first photo remains the cover. Choose JPEG, PNG or WebP. Use consistent lighting, a plain background and a flat garment or mannequin.
2. Enable **Fashion studio**. Choose garment, model and fit. Enter fabric, and optionally GSM, pattern and sleeve. Label one front and one back photo. Left, right, top, fabric and detail views are optional. A seller can save incomplete garment details as a draft.
3. In step 4 use **Size** and **Colour** options for sellable SKUs. Return to the measurement rows for each active size. Colour variants share the same size row. A missing Size option uses “One size”. Use full chest circumference and length for tops, waist circumference and length for bottoms. Shoulder, sleeve and hip are optional. All dimensions are in centimetres.
4. Submit for product review. Check the dashboard's product drawer to compare the photos, size rows and listing. Use the existing product correction flow for inaccurate details.
5. The storefront continues to use its existing image and model logic. Enabling this section does not trigger AI processing, set a customer-visible approval flag or change the selected cart SKU.

### Drag-and-drop preview

In **My products** or **Product approvals**, open **Fashion studio**. Search for products, confirm their garment type and drag each card onto the model. The Wear button supports touch and keyboard input. Each top or bottom replaces the previous item in that slot. Choose Male or Female, rotate the model, zoom, compare the source photos or remove an item. The outfit lasts until the studio closes.

A seller can choose **Set model** for a worn item. Check the proposed model and garment type in step 3, then save the listing. The editor also offers Unisex. Administrators can preview the same combinations without changing seller data. The storefront still uses its own model selection logic.

In step 3, drop files onto the upload area or browse for photos. Drag gallery thumbnails to reorder them or use the arrows. Drag a photo to Front or Back, or select the role below the thumbnail. Moving an assigned photo between these two roles swaps the assignments. Preview on 3D model opens the same renderer for a single garment.

The renderer loads Three.js on demand. The two files in `public/models` come from the storefront’s CC0 mannequin exports of Bozar’s Human Basemeshes. The adapted geometry and image processing code in `src/pages/products/studio` uses the same anchors and limb weights. It projects separate front and back images over a fitted surface. Missing backs and inaccessible textures use neutral materials. Enable image-host CORS for the admin origin. The Photos view works without WebGL. Measurements are for review and do not reshape the mannequin.

### Pilot storage contract

The panel uses `POST /vendor/products` and `PATCH /vendor/products/:id`. Uploads use `POST /uploads/images/products`. Gallery URLs remain the source of truth. The panel binds photo roles to URLs while editing and saves labels in gallery order. Each role also contributes to the image's descriptive alt text. Keep gallery edits and photo assignments together.

Example of the existing product's `specs` object for a three-photo gallery and one size

```json
{
  "fashion_garment": "Shirt",
  "fashion_model": "Unisex",
  "fashion_fabric": "Cotton",
  "fashion_gsm": "180",
  "fashion_pattern": "Plain",
  "fashion_fit": "Regular",
  "fashion_sleeve": "Long",
  "fashion_views": "Front, Back, Fabric",
  "fashion_cm_1": "M — Chest 100, Shoulder 44, Sleeve 62, Length 72"
}
```

The API's `cleanSpecs` accepts 40 fields total, 200 characters per value and lowercase keys up to 40 characters. Reserve the listed keys and `fashion_cm_<number>` in category configuration. Each measured size consumes one field. Store only public catalog information here. Disabling Fashion studio removes the panel's garment fields on the next save. This pilot checks completeness in the panel. The API does not enforce the garment rules, inspect image content or distinguish separate photos of the same view. Other clients changing gallery order can invalidate the mapping. Migrate to stable image IDs and server validation before using the data for generation.

## Proposed production pipeline

```mermaid
flowchart TD
  A[Seller saves garment revision] --> B[NestJS validates ownership and inputs]
  B --> C[PostgreSQL job and outbox]
  C --> D[Redis queue and worker coordinator]
  D --> E[Python image validation and segmentation]
  E --> F{Compatible template?}
  F -->|Yes| G[Fit template and project textures]
  F -->|No| H[Manual review or reconstruction pilot]
  H --> G
  G --> I[Blender export and GLB checks]
  I --> J[Private R2 preview]
  J --> K[Seller review]
  K --> L[Moderator review]
  L --> M[Approved revision on CDN]
  M --> N[Storefront compatibility lookup]
```

### Service boundaries and failure handling

- NestJS owns permissions, catalog revisions, quotas, job state and publication. A transaction records an immutable input snapshot and an outbox event. A Node coordinator can use BullMQ with Redis and call a separate Python service. Keep Python, Blender and GPU dependencies outside the panel and the checkout path.
- Key jobs by vendor, product revision, input image IDs, template version, profile and pipeline version. Repeated requests return the same job. Reject stale results if the source listing changed. Preserve the previous approved asset until replacement only when still compatible.
- Validate image ownership, decoded dimensions, format, duplicate views and acceptable resolution on the server. Return actionable correction requests for missing views, low confidence or unsupported cuts. Limit retries to transient failures. Record attempt count, elapsed time, cost, error code and request ID. Give workers timeouts and enforce per-vendor budgets.
- Keep source assets and unapproved output private. Provide expiring review URLs. Validate GLB geometry, scale, textures, external references, material count, clipping and compatibility before publication. Publish immutable versioned URLs with suitable CORS headers. Retain an approval log and support rollback.
- Poll job status with TanStack Query while a job is active. Stop on completion, rejection, failure or navigation. Display actual stages supplied by the worker. Add push updates only if polling becomes a bottleneck.

### Data model to add

| Record | Required identity and constraints |
| --- | --- |
| Garment revision | Vendor, product, catalog revision, slot, fit, fabric, pattern, sleeve and ordered gallery references. Require unique front and back views per input set. |
| Measurements | Garment revision and size code, typed decimal centimetres. Map each active variant to one size and colour. |
| Model and body profile | Model version, dimensions, units, pose, rig version, attachment points and GLB key. Start with the two existing bodies and verify compatibility before adding slim, broad or curvy profiles. |
| Garment template | Category, slot, cut, version, UV layout and supported rig versions. |
| Asset and compatibility | Immutable asset version, source revision, method, template, model profile, size, colour, GLB and texture keys, checksums and validation results. Unique active approved version per compatible combination. |
| Job and review history | Idempotency key, state transitions, attempts, timestamps, actor, decision and correction reason. |
| Saved outfit and items | Optional later migration for cross-device sync. Use customer ownership, slot, variant ID and quantity. Recheck variants on load. |

### Proposed REST contract

These routes are for future backend implementation. The current admin panel makes no calls to them.

| Method and route | Expected outcome |
| --- | --- |
| POST /vendor/products/:id/garment-jobs | Validate the selected revision and return a job ID and status with HTTP 202. |
| GET /vendor/garment-jobs/:id | Return the authorized seller's stage, retry information, corrections or preview URL. |
| POST /vendor/garment-assets/:id/review | Accept a preview or request changes with a reason. |
| POST /admin/garment-assets/:id/review | Approve or reject a specific seller-accepted version with an audit record. |
| GET /products/:id/garment-assets | Return only approved, compatible versions for the requested variant and body profile. |
| GET /doll-models | List published profiles, supported slots, versions and fallback imagery. |

Use explicit transitions from queued through validating, generating, fitting, checking, seller review, moderator review and published. Allow cancellation before publication, failed jobs with a retry policy, and changes requested at either review. Corrections start a new revision. Reject unauthorized or stale transitions server-side.

## Delivery gates

1. **Seller pilot.** Verify draft, reopen, submit and moderation with a real staging account. Exercise multi-file uploads, gallery removal, multiple colours and sizes, non-apparel editing, rejected products and the 40-field limit. Run `bun run check` in this panel.
2. **Template pilot.** Prepare one approved top and bottom for each existing adult model. Test front, back and both side views, drag, zoom, mobile memory and 2D fallback. Keep model, size and colour changes tied to compatible assets. Never scale one mesh and advertise a new fit.
3. **Worker pilot.** Compare a representative signed-off photo set against manual templates. Measure quality, rejection reasons, processing time and cost. Exercise duplicate submissions, timeouts, stale jobs, moderation and rollback before opening generation to sellers.
4. **Storefront rollout.** Release by category behind a feature flag. Recheck inventory, current prices and disabled variants at cart time. Track render failures and cart errors. Retain normal shopping for products without approved assets.
5. **Expansion.** Evaluate reconstruction, traditional garments, layering, additional body profiles and saved outfits against pilot results. Treat customer-photo try-on as a separate project with consent and retention controls.

The original 13-week estimate assumes available artists, a processing provider and a small catalog. Re-estimate after the template pilot establishes quality targets, asset creation effort, GPU cost and device performance.
