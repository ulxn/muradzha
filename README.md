МУРАДЖА • v1.15.6

Run `npm run deploy` from the project root. It automatically downloads the matching KFGQPC Hafs v20 font and Quran text during the build if missing, verifies them, builds the offline cache, tests the project, and deploys the `public` directory to Cloudflare Pages. No manual font import is needed.

If your network cannot access QuranEnc, the build stops rather than deploying a missing font. Download the official `Hafs_20.zip` from https://quranenc.com/downloads/assets/Hafs_20.zip, then use `node scripts/import-hafs20.mjs --archive /path/to/Hafs_20.zip` followed by `npm run deploy`.
