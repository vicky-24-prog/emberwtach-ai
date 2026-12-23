# Forest Intelligence

The [desktop Command Center](docs/screens/after/Command%20Center-1440.png) puts imagery first. Start with the selected scene and evidence score. The trend, terrain and prior analyses provide context. Preserve source names, timestamps and units when extending cards. Distinguish an unavailable measurement from a measured zero.

## Shared rules

Use frontend/src/forest.css for shell and page overrides. The background is #050d09, panels #0c1c14, borders #254536, primary text #e6f3eb, secondary text #9ab7a6 and accent #65d99b. Use Inter for labels, JetBrains Mono for changing values and Lucide for controls. Visible focus uses #90efb6. Pair status color with text. Keep the desktop rail compact at 72 px and retain accessible navigation names on narrow screens. Allow stacked panels and local table scrolling. Check reduced motion and keyboard focus after interaction changes.

## Asset provenance

The SVG marks and procedural terrain are project artwork. WebP scenes 0–11 are generated illustrations for interaction and degradation demonstrations. Scenes 8–11 include forest smoke, cloud, sun and satellite-style imagery. These illustrations carry no measured location, fire perimeter or scientific ground truth. Keep them outside training and evaluation. Each simulated prediction is computed from supplied pixels. The optional geographic view uses attributed OpenStreetMap tiles and manually supplied coordinates. Tiles can disclose the viewed area to the provider.

Actual GWFP and Pyro25 previews retain their [source terms](DATASET_CARD.md), including when visible in screenshots. Review redistribution rights before publishing. Keep the project marks separate from third-party artwork and retain bundled font and icon license notices.

## Regression review

Compare the [original pages](docs/screens/before/) with [current captures](docs/screens/after/). Inspect the header, image cropping, score sizing, narrow navigation, table overflow and unloaded map or chart placeholders. Run tests/visual.spec.ts with both local services active. It regenerates current screenshots.
