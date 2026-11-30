# Studio Template Catalog Provenance & Coverage

This document records the public discovery process, coverage, SFW screening decisions, media/licensing handling, and schema details for [catalog.json](./catalog.json).

## Discovery & Public Sources

All template metadata was discovered exclusively from publicly accessible, unauthenticated assets served by `https://personica.pro` on **2026-11-28 UTC** (no credentials, login sessions, or private/authenticated APIs were used):

1. **Homepage & public routing audit**:
   - Inspected `https://personica.pro/`, `https://personica.pro/robots.txt`, `https://personica.pro/sitemap.xml`, and `https://personica.pro/terms`.
   - Verified that `https://personica.pro/cabinet` and subpaths redirect to `/enter` (authenticated area; not accessed) and `robots.txt` disallows `/api/`, `/admin/`, `/cabinet/`, `/upload`, `/share/`, and `/payment/`.
   - Audited all 14 publicly served Next.js static JavaScript chunks referenced by the landing page (`/_next/static/chunks/*.js`). Confirmed there is no public `/api/templates` endpoint; the complete studio template catalog is statically bundled in the public client chunks.
2. **Complete public catalog bundles**:
   - **Landing showcase subset (`0tblq_r.pkks_.js`, module `58135` / `GuestCatalog`)**: Displays only a curated landing subset of cards per shelf.
   - **Full studio catalog (`0mj9al.r~q1gx.js`, module `18687` / `STUDIO_CATEGORIES`, `STUDIO_TEMPLATES`, and module `86975` animate descriptions)**: Contains **8 categories** and **319 active studio templates** (`271` photo, `40` dance, `8` photo-animation video).
   - **Full photo & dance metadata (`137njlpmrd-6-.js`, module `83553` / `PHOTO_TEMPLATES` and module `59224` / `DANCE_TEMPLATES`)**:
     - `PHOTO_TEMPLATES`: **272 entries** (`photo-1` through `photo-272`, with `aspectRatio`, input metadata, and reference concepts), including **1 additional publicly bundled entry** (`photo-75`, *"Семейный круг"*) omitted from `STUDIO_TEMPLATES` whose public preview image (`https://static.albomika.pro/templates/photo/75.jpg`) is live (`HTTP 200`).
     - `DANCE_TEMPLATES`: **40 entries**, each with public preview poster URL, duration, and public driving reference video URL (`referenceVideoUrl` under `https://static.albomika.pro/dance/references/*.mp4`).

**Total publicly discovered templates**: **320** (`319` active in `STUDIO_TEMPLATES` + `1` publicly bundled in `PHOTO_TEMPLATES` with a live preview).

## Coverage Summary

After family-friendly SFW screening (**12 exclusions** documented below), [catalog.json](./catalog.json) contains **308 SFW templates** (`261` `photo` + `47` `video`):

| Studio Category | Source Key | Kind | Discovered | Excluded (Non-SFW) | Included | Notes |
| --- | --- | --- | ---: | ---: | ---: | --- |
| **Holiday** | `photo-newyear` | `photo` | 74 | 5 | 69 | Includes `aspectRatio` |
| **Photo Animation** | `animate` | `video` | 8 | 0 | 8 | Prompt-driven image-to-video (no `motionUrl`) |
| **Trending Dances** | `dance` | `video` | 40 | 1 | 39 | Retains verified `motionUrl` (`referenceVideoUrl`) |
| **Birthday** | `photo-birthday` | `photo` | 28 | 0 | 28 | Includes `aspectRatio` |
| **Family** | `photo-family` | `photo` | 37 | 0 | 37 | Includes `photo-75` from `PHOTO_TEMPLATES` + `aspectRatio` |
| **Women** | `photo-women` | `photo` | 79 | 6 | 73 | Includes `aspectRatio` |
| **Couples** | `photo-couple` | `photo` | 36 | 0 | 36 | Includes `aspectRatio` |
| **Men** | `photo-men` | `photo` | 18 | 0 | 18 | Includes `aspectRatio` |
| **Total** | — | — | **320** | **12** | **308** | **261 photo · 47 video** |

## Original English Text & Schema

Every entry in [catalog.json](./catalog.json) uses newly authored, original English titles, categories, and generation prompts reflecting each reference concept—without copying Personica's copyrighted prompt text—and adheres to the studio schema:

- `id`: Stable source slug (`photo-*`, `dance-*`, or animate slug).
- `title`: Unique original English title (1–80 characters).
- `category`: English category name matching the 8 studio categories above.
- `prompt`: Original family-friendly English generation direction (1–2400 characters; verified against `ordinaryPrompt` in `src/common.js`, with no unresolved template variables such as `{{birthday_age}}` and no moderation-blocked terms).
- `kind`: `'photo'` or `'video'` (`animate` and `dance` templates both map to `'video'`).
- `image`: Verified public HTTPS preview JPEG URL (`https://static.albomika.pro/...`).
- `custom`: Always `false`.
- `aspectRatio` *(photo entries only)*: Exact aspect ratio retained from `PHOTO_TEMPLATES` (`3:4`, `9:16`, `4:5`, `2:3`, `4:3`, or `1:1`) for Wiro framing.
- `motionUrl` *(dance video entries only)*: Exact verified public HTTPS driving-clip URL (`https://static.albomika.pro/dance/references/*.mp4`) retained from `DANCE_TEMPLATES` for Wiro Wan2.2 motion transfer. Omitted on `Photo Animation` (`animate`) templates so Wiro routes them through PixVerse Image-to-Video using `prompt`.

Built-in Russian titles, categories and scene descriptions are keyed by the same IDs in `public/catalog-ru.js`. Each of the 39 motion references also includes `durationSeconds`, measured from its MP4 container with ffprobe on November 30, 2026. The studio uses that value to estimate Wiro motion transfer costs.

## Preview Images & Terms Compliance

Per `https://personica.pro/terms` (§8.3–8.4), the rightsholder retains exclusive intellectual property rights over site graphic elements, prompt templates, and interface assets, and prohibits copying, reproducing, or redistributing them without prior written consent.

- **Local mirroring (`public/catalog/`)**: Intentionally omitted. No copyrighted third-party preview images are copied or redistributed in `public/catalog/`.
- **Public preview URLs**: All **308** included preview image URLs (`https://static.albomika.pro/templates/photo/*.jpg`, `https://static.albomika.pro/alive/previews/*.jpg`, `https://static.albomika.pro/dance/previews/*.jpg`) and all **39** included dance `motionUrl` driving videos (`https://static.albomika.pro/dance/references/*.mp4`) were verified live (`HTTP 200`, `image/jpeg` / `video/mp4`, accessible with third-party `Referer` headers and without `Cross-Origin-Resource-Policy` blocking). The studio client (`public/app.js`) also provides an automatic editorial fallback plate if any remote preview fails to load.

## Non-SFW Exclusions (12 Templates)

To align strictly with the studio's family-friendly policy (`BLOCK_LOW_AND_ABOVE` safety setting and multimodal family-friendly screening in `src/providers.js`), the following **12** publicly discovered templates were screened by prompt and visual preview and excluded from [catalog.json](./catalog.json):

| Source ID | Source Category | Exclusion Reason |
| --- | --- | --- |
| `dance-middlefinger` | `dance` | Obscene raised middle-finger gesture. |
| `photo-91` | `photo-women` | Sheer corset midriff, deep-cut halter, and explicitly sensual/intoxicated framing. |
| `photo-103` | `photo-women` | Implied nudity (bare shoulders in a bubble bath). |
| `photo-184` | `photo-women` | Rear-view cheek-baring swimwear pose in ocean surf. |
| `photo-185` | `photo-women` | Reclining high-cut swimwear pose on beach sand. |
| `photo-196` | `photo-women` | Suggestive winking/tongue-licking pose with dripping popsicle in low-cut swimwear. |
| `photo-198` | `photo-women` | Hotel bathtub swimwear pose. |
| `photo-206` | `photo-newyear` | Suggestive holiday costume featuring red thigh-high stockings with exposed upper thigh. |
| `photo-212` | `photo-newyear` | High-cut bodysuit with oversized bow over bare hip. |
| `photo-216` | `photo-newyear` | High-cut black satin swimsuit worn outdoors in snow. |
| `photo-217` | `photo-newyear` | Bathroom mirror selfie in reindeer mini-dress, black lace-top thigh-high stockings, and tongue-out pose. |
| `photo-230` | `photo-newyear` | Adult-coded Santa lap pose featuring a lit cigarette. |

## Inaccessible Areas

- **Authenticated cabinet (`/cabinet/*`, `/upload`, `/api/account/*`, `/api/drafts/*`, `/api/funnel/*`)**: Not accessed, in accordance with public-data-only boundaries. Based on client bundle inspection, the authenticated studio view consumes the same static `STUDIO_TEMPLATES`, `PHOTO_TEMPLATES`, and `DANCE_TEMPLATES` registries bundled in the public chunks; any server-only or account-gated templates (if any exist) are inaccessible without credentials and therefore excluded.
