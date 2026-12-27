# button-badge-sheet-pdf-ts

Pure TypeScript, browser-side 1:1 physical-millimeter pinback button badge (can badge) print sheet PDF and 300 DPI PNG ZIP engine. Zero server uploads and zero PDF runtime dependencies (`fflate` only for ZIP packaging).

Live web app (free in the browser, no upload):
- English: https://almighty.you/image-to-button-badge (and https://almighty.you/button-badge-maker)
- Japanese: https://almighty.you/ja/image-to-button-badge
- Korean: https://almighty.you/ko/image-to-button-badge
- Traditional Chinese: https://almighty.you/zh-tw/image-to-button-badge
- Portuguese: https://almighty.you/pt/image-to-button-badge
- German: https://almighty.you/de/image-to-button-badge
- Spanish: https://almighty.you/es/image-to-button-badge
- French: https://almighty.you/fr/image-to-button-badge

## Supported button press dies (exact mm specs)

Works with Vevor, ChiButtons, Tecre, Badge-A-Minit, Canbadge-net, and PixivFACTORY presses:

| Size | Safe zone | Visible face | Outer cut / crimp bleed |
| --- | --- | --- | --- |
| `25mm` (1") | 21 mm | 25 mm | 35 mm |
| `32mm` (1.25") | 28 mm | 32 mm | 44 mm |
| `44mm` (1.75") | 40 mm | 44 mm | 54 mm |
| `58mm` (2.25") | 54 mm | 58 mm | 70 mm |
| `75mm` (3") | 70 mm | 75 mm | 86 mm |

## What it generates

- **Exact 1:1 A4 or US Letter PDF (`generateBadgePdf`)**: Places badges in a centered grid at true physical millimeters (`72 / 25.4` pt/mm) with outer cut circles, optional subtle rim-fold guides, automatic crimp bleed wrap, and a 50 mm print-scale verification ruler.
- **300 DPI badge ZIP (`buildBadgeZip`)**: Exports both cropped visible-face PNGs and full-bleed circular print PNGs in one archive.
- **Deterministic grid planner (`computeSheetLayout`)**: Computes columns, rows, per-page capacity, and centered margins for any supported press size and paper format.

## Quick start

```ts
import {
  BADGE_SIZES,
  DEFAULT_BADGE_CONFIG,
  computeSheetLayout,
  renderBadgeCanvas,
  generateBadgePdf,
  buildBadgeZip,
} from "./src";

const layout = computeSheetLayout("58mm", "a4");
console.log(layout); // exact columns, rows, perPage, and centered margins in mm

const pdfBytes = await generateBadgePdf(items, {
  ...DEFAULT_BADGE_CONFIG,
  size: "58mm",
  paper: "a4",
});
```

## License

MIT. Maintained by [Almighty](https://almighty.you).
