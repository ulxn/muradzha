# МУРАДЖА • v2.0.0

**Full Qur'an murāja'ah engine** • 114 surahs • 6,236 ayat • 30 juz.

This package contains the complete application source and the approved, self-hosted KFGQPC Hafs v20 WOFF2 font. **The 6,236 verse texts and translations are intentionally not included in this source ZIP**: the first build downloads the official matched Hafs_20.zip and Saheeh International translations, verifies all of them, then creates **114 static, hash-named JSON assets** under `public/quran/`. The first build needs a network connection to QuranEnc. If download or validation fails, `npm run deploy` stops **before deployment**. No dummy/test text is included in this release.

## Deploy on Cloudflare Pages

1. Extract this full ZIP to a **fresh, empty directory**. Keep the v1.15.10 backup separately.
2. Install Node.js 20+ and use a terminal at this project root. No `npm install` is needed. Wrangler is invoked by `npx`, which may download it if not installed.
3. Run `npm run deploy`. This generates all 114 chapter datasets, verifies 6,236 Arabic/English verse pairs and juz boundaries, builds content-hashed assets, runs tests, and uploads `public/` to the **existing** `muradzha` Cloudflare Pages project.
4. To rebuild and test without deploying, run `npm run build`. To re-deploy generated content, run `npx wrangler pages deploy public --project-name muradzha --branch main`.

The official Hafs package is at https://quranenc.com/downloads/assets/Hafs_20.zip. If needed, manually download this exact official package and set environment variable `MURADZHA_HAFS_ARCHIVE` to its local absolute path before running `npm run build`. Script pins its SHA-256 and checks its font matches the bundled WOFF2; if the upstream archive changes, builds fail safely until independently reviewed.

`MURADZHA_TRANSLATIONS_DIR` can point to already-downloaded official JSON responses named `001.json` to `114.json` in the response shape of `https://quranenc.com/api/v1/translation/sura/english_saheeh/1`. Use only verified official responses.

## User experience and storage

- Click the **current surah title** to open a searchable picker with **All Surahs** and **By Juz** tabs. Surah numbers, Arabic names, and within-juz ayah boundaries are shown.
- Keep existing Word/Phrase/Verse practice, Back/Shuffle/Next, directions, range editing, themes, and Saheeh translation with explanatory footnotes.
- Core and default Surah 68 are cached for offline use once the service worker installs. Other surahs download on demand and remain cached after a successful visit. The selector has an **explicit 'Download all'** action to cache all 114 surahs offline. The app makes no runtime requests to QuranEnc or external CDNs.
- V2 saves only to `muradzha-practice-v2`. It may read `al-qalam-murojaah-v1` as a migration fallback, but never overwrites that old key.

## Roll back to v1.15.10

Extract `muradzha-v1.15.10-full-rollback.zip` to a **different empty directory**, then run:

```bash
npm run build:cache
npm test
npx wrangler pages deploy public --project-name muradzha --branch main
```

This redeploys the original v1.15.10 app to the same Pages project. Its separate local storage data is preserved unless you clear browser site data. Do not merge v1.15.10 files over v2.

## Data provenance and ethics

- Arabic text: QuranEnc KFGQPC Uthmanic Hafs v20, matched to the included official WOFF2 font; pinned source archive SHA-256.
- Translation: QuranEnc `english_saheeh` (Saheeh International / Noor International), version 1.1.2, preserved verbatim with footnotes.
- Respect source attribution and conditions: https://quranenc.com/en/home/about/conditions
- Surah names are display metadata, not Qur'an text. Juz boundaries are stored as explicit first ayah identifiers. Segmentation into Word/Phrase modes is an app exercise aid, not a scholarly tajwid or verse division.

The release is QA-tested with a **synthetic dataset used only in private testing** (114 chapters / 6,236 structural rows). **Live Cloudflare deployment and the complete official content download could not be verified in the authoring environment**, where external binary downloads are blocked. Only a successful build from the authentic source is deployable.
