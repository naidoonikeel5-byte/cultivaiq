# Agricultural knowledge and data

No external crop knowledge dataset is integrated in this MVP. Farm readings remain simulation fixtures. A separately labelled NASA POWER endpoint can retrieve location-scale weather estimates on request; these are not farm sensor observations.

## Source review (accessed 2026-11-24)

This is a source qualification record, not a crop recommendation. Public availability does not grant CultivaIQ permission to reproduce or commercially redistribute a publication. No thresholds or treatment rules from these sources are active in the application.

| Source | Verified relevance | Rights and current decision |
|---|---|---|
| [ARC-Roodeplaat, Commercial Vegetables](https://www.arc.agric.za/arc-vopi/Pages/Crop%20Science/Commercial-Vegetables.aspx) | South African hydroponic tomato research, open-bag systems, fertigation and cultivar trials. ARC itself notes limited comparative local tomato production-system information. | ARC page carries a copyright notice. No reuse licence was found in this review. Keep as a linked reference for qualified review; do not copy or ingest its content into a commercial knowledge base without permission. |
| [ARC, Hydroponic Vegetable Production](https://www.arc.agric.za/arc-vopi/Pages/Crop%20Science/Hydroponic-Vegetable-Production.aspx) | Local context on hydroponic systems and greenhouse operations; cites the 2014 *Guide to Hydroponic Vegetable Production* as its source and provides a contact for uncertainty about pest/disease identification. | The cited guide is sold by ARC (listed price R400) and the page is copyrighted. No open commercial reuse grant was identified. Reference only; obtain written permission and technical review before reproduction or adaptation. The page itself also warns identification can be difficult and only registered pesticides may be recommended. |
| [ARC Production Guidelines](https://www.arc.agric.za/arc-vopi/Pages/Production-Guidelines.aspx) and [Summer Vegetables PDF](https://www.arc.agric.za/arc-vopi/Leaflets%20Library/Production%20Guideline%20for%20Summer%20Vegetables.pdf) | General South African summer-vegetable/tomato information, principally field production; not a greenhouse/hydroponic threshold source. | ARC copyright notice; no reuse licence found. Do not apply field rates or schedules to greenhouse/hydroponic tomato. Reference only pending permission and agronomist interpretation. |
| [FAO protected-tomato manual (Spanish)](https://www.fao.org/4/a1374s/a1374s00.pdf) and [FAO rights and permissions](https://www.fao.org/publications/about-fao-publishing/permissions/) | A Colombian protected-cultivation tomato manual; potentially useful for general research, but geography, production context and age limit direct transfer to South African systems. | FAO permits copying/downloading for private study, research, teaching and non-commercial products/services with acknowledgement, unless otherwise indicated. Commercial reuse/adaptation requires checking the item-specific terms and requesting permission where needed. Not integrated into this commercial product. |
| [Wageningen UR, Cultivation of Tomato, Technical information sheet No. 8](https://edepot.wur.nl/403806) | Greenhouse/soilless tomato technical sheet. Useful as a research lead, but dated/context-specific values and even apparent table/crop labels require source-author review before use. | No reuse licence was identified on the document during this review. Treat as copyrighted reference material; link for review only, do not copy or ingest. Not South African validation. |

### Qualification outcome

- **Suitable for linked bibliography and human review:** ARC hydroponic and commercial vegetables pages, ARC field production guide with a strong context limitation, FAO protected tomato manual, and Wageningen technical sheet.
- **Not cleared for commercial content ingestion or redistribution:** no reviewed item has a confirmed permission grant suitable for embedding its text, tables, images, thresholds or derived rules in CultivaIQ. Seek written permission or separately documented licences before such use.
- **No active crop thresholds:** review confirmed relevance leads, not threshold validation. Establish cultivar, growth-stage, substrate/system and measurement context; cite primary evidence; record uncertainty; and obtain qualified agronomist approval before enabling any crop-specific rule.
- **No pest/chemical automation:** pesticide recommendations require correct identification, local registration/label checks and qualified human oversight. The ARC page explicitly emphasizes these constraints.

## Provenance requirements

Before any item is used as decision support, capture title, author/publisher, URL or stable identifier, publication/update date, licence/usage basis, retrieval time, applicable crop/variety/stage/location/system, extraction method, review status, reviewer identity/qualification, review date, limitations and version. Preserve the distinction between facts transcribed from a source, locally reviewed guidance, and a model/rule derived from evidence. Record conflicting sources instead of silently choosing one.

FarmDNA currently stores user-entered tomato profile drafts and source metadata per organisation. Submitted URLs, licences, publisher claims and threshold values have not been independently verified. A `review_requested` label is only a record state; it does not notify or authenticate an agronomist. No draft threshold is used by deterministic demo rules. Do not activate crop advice until source suitability, rights and qualified review have been checked and documented.

## Weather data boundaries

The Weather & Climate workspace can query NASA POWER Daily for mean/minimum/maximum 2 m temperature, corrected precipitation and 2 m relative humidity at a selected coordinate. These are gridded daily estimates, not greenhouse readings or short-term forecasts. Date windows are limited to 31 past days. The interface sends coordinates only after explicit user submission and displays NASA POWER attribution. Open-Meteo's free API terms limit it to non-commercial use; the paid commercial service is not enabled without owner approval.
