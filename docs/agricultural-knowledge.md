# Agricultural knowledge and data

No external crop knowledge dataset is integrated in this MVP. Farm readings remain simulation fixtures. A separately labelled NASA POWER endpoint can retrieve location-scale weather estimates on request; these are not farm sensor observations.

Before use, evaluate source authority, crop/variety/stage relevance, geography, collection method, update cadence, uncertainty and commercial licensing. Candidate sources named in the product brief include FAO, the South African Agricultural Research Council, NASA POWER, Wageningen Autonomous Greenhouse Challenge, PlantVillage, PlantDoc and weather providers. Their current terms and suitability must be independently verified before integration.

Every retrieved item should retain title, author/publisher, URL or stable identifier, publication/update date, licence/usage basis, retrieval time and applicable crop/location context. Agronomist-approved guidance should be versioned and reviewable.

The FarmDNA MVP stores user-entered tomato profile drafts and their source metadata per organisation. Submitted URLs, licences, publisher claims and threshold values have not been independently verified. A `review_requested` label is only a record state; it does not notify or authenticate an agronomist. No draft threshold is used by the deterministic demo rules. Do not activate crop advice until source suitability, licence and qualified review have been checked and documented.

The Weather & Climate workspace can query NASA POWER Daily for mean/minimum/maximum 2 m temperature, corrected precipitation and 2 m relative humidity at a selected coordinate. These are gridded daily estimates, not greenhouse readings or short-term forecasts. Date windows are limited to 31 past days. The interface sends coordinates only after explicit user submission and displays NASA POWER attribution. Open-Meteo's free API terms limit it to non-commercial use; the paid commercial service is not enabled without owner approval.
