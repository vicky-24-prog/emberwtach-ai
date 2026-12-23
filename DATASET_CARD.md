# GWFP v4 and Pyro25

## V2 additions

Rechecked the [GWFP v4 directory](reports/v2-inventory.json) against [Kaggle](https://www.kaggle.com/datasets/emadeldeenhamdan/wildfire). It reports CC BY-NC-SA 4.0 and 59,616,234,114 bytes. The archive lists 34,706 JPEG and 123,127 PNG entries, including derived patches and masks, plus 321 MP4, 13 MOV, 48 AVI and one WMV. No standard box sidecars appeared. Only bounded subsets were decoded.

The [multi-source draw](reports/diverse-sources.json) replaces 48 training smoke images. It contains related frames, flip variants and dated patches. The additional GWFP probe takes 12 midpoint entries per category from fog, validation negatives, validation smoke and validation flame. All 48 decoded with nine near links and no exact duplicates. Fog is from one Pexels sequence and smoke from one DeLuz incident. The [wooded hillside](reports/negative-sources.json) is qualitative. Generated scenes never enter the benchmark.

[Pyro25](https://huggingface.co/datasets/pyronear/wildfires2025) lists Apache 2.0. Its class 0 smoke boxes support six training and three validation examples for the separate YOLO wiring test. Eleven box-positive test images probe the classifier. No independently verified negative external cohort is available. Source prefixes and perceptual hashes reduce known overlap risk. They cannot prove camera independence.

The [original paper, arXiv v1](https://arxiv.org/pdf/2606.10174) describes patch classification and a frequency branch. The [Kaggle release](https://www.kaggle.com/datasets/emadeldeenhamdan/wildfire) API returned version 4, 59,616,234,114 bytes and CC BY-NC-SA 4.0. The [license](https://creativecommons.org/licenses/by-nc-sa/4.0/) requires attribution, noncommercial use and share-alike for adaptations. Credit Emadeldeen Hamdan and coauthors, *A Large Scale Open-Source Image and Video Dataset for Robust Wildfire Detection and Classification*. Check underlying footage rights before redistribution. This repository excludes original media, decoded frames and weights from Git.

## Measured inventory

[Central-directory audit](reports/index.json) via anonymous HTTP range reads of the versioned 56,491,799,051-byte ZIP. The complete archive would exceed the 44.5 GiB free at inspection. The files include 34,706 JPG and 123,127 PNG entries, plus 321 MP4, 13 MOV, 48 AVI and 1 WMV. There are 157,833 image-format entries and 383 videos with zero repeated member paths. Copies in processed sets and tracked fog label PNGs count toward the image total. No XML, TXT, CSV or JSON members indicating ordinary box annotations appeared. No GWFP boxes were assumed. The paper and card give approximate curated counts which differ from this release. For example, the archive has only four entries under ember Videos.

| Official folder | Train | Validation | Target |
|---|---:|---:|---|
| Fire Flame |495|123| flame → evidence |
| Smoke |20198|5347| smoke → evidence |
| Negative samples |21982|5680| negative |
| NS_Extra |886|0| Excluded pending semantics |

The classification downloader selects only the first three rows. The card states that original sources were separated before patches. Keep that train/validation split. There is no official classification test directory. Raw Fire_Flame, No Fire No Smoke, Smoke, Fog Images, nir Fire and No nir Fire are separate collections. Never concatenate them with the official partitions. Fog is a hard negative, NIR describes modality, and NIR fire has no verified flame/smoke subtype. Ember video presence does not supply frame labels. Never use a whole video as positive unless frame-level interpretation has been reviewed. Unknown folders, including tracked A/B masks, are excluded.

## What was checked locally

Sample mode takes the first 48 training and 18 validation files per class in ZIP order. This intentionally small convenience sample has serious source and ordering bias. ZIP extraction checks CRC on reads. OpenCV decoded 198 images, one exact duplicate was removed, 52 near links joined groups and no cross-split group was quarantined. All requested sample images were present. Full content integrity, missing originals, duplicate footage and original event independence remain unknown. One additional [drone MP4](reports/video-source.json) was decoded for transport evaluation only.

The inspector uses SHA-256 of decoded pixels and a 64-bit dHash with Hamming distance ≤2. Three bands limit candidate comparisons. Union by connected components keeps transitively linked sources together. Similar uniform scenes may collide and crops may escape. Supply reviewed metadata before relying on independence. Add sources.csv at a custom root with path,group,label,modality columns. Use slash-relative filenames and a stable event/video/camera ID in group. The folder split wins if present. Unsplit corpora use two seeded group partitions targeting 70/15/15 by group count. Review class coverage and collisions in audit.csv. Small groups may make this impossible.

## External smoke probe

[Pyronear wildfires2025](https://huggingface.co/datasets/pyronear/wildfires2025) lists Apache-2.0 and YOLO files. [Pinned revision and selections](reports/pyro.json). The probe scans the first 1,000 listed Pyro25 test images, accepts at most one per two-token prefix with explicit normalized class-zero smoke boxes and verifies image LFS SHA-256. It retained 11 smoke examples. The prefixes are heuristic. No negative labels were inferred. Exact, near-hash and source ID screening found zero overlaps against our development manifest. Source footage overlap remains possible. No full Pyro25 audit or detector result is claimed.

## Visual provenance

The local 0–7 WebP tiles come from a single generated contact sheet made with OpenAI image generation for this project, split using Sharp. They depict distant smoke, clear woodland, early smoke, dense smoke, flames, valley fog, twilight and embers. All are illustrative. They have no GPS, time, benchmark labels or training role. The flame and radar SVG was drawn for EmberWatch. The map uses attributed OpenStreetMap tiles. No incident positions are seeded.
