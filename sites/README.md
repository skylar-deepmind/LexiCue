# LexiCue marketing sources

The homepage presents the approved Mac and iPhone preview, followed by five independent feature demonstrations. The online experience, download, guide and support pages have their own URLs.

## Website and online experience

- `landing/` contains the homepage, download and online experience templates. `public/landing/` contains their styles, translations, small animations and media. `scripts/render-landing.mjs` renders the initial HTML for each existing public route.
- The homepage, download and experience pages share eight language options and the same appearance preference. Automatic language uses the browser’s preferred languages. The guide and embedded product interface use their existing English, Simplified Chinese, Japanese and German translations.
- `demo/entry.tsx`, `demo/runtime.ts` and `vite.demo.config.mjs` reuse the current product app with browser adapters. The iframe has isolated sample materials, definitions, saved contexts and settings. Refreshing the same tab preserves its session. Language and appearance messages update the current iframe in place.
- A Pages deployment reads the public GitHub Releases and lists the newest complete macOS and Windows/Android installer sets alongside the iOS testing status. The four README files and guides point to stable download links. The guides and four generated README files keep their existing documented release and source-version context.

## Build and verify

Install both dependency sets from the lockfiles, then run:

```sh
npm ci
npm --prefix sites ci
node sites/scripts/readmes.mjs
npm --prefix sites run build
npm --prefix sites run check
npm --prefix sites test
```

The build produces 48 localized pages plus the marketing and demo bundles in `sites/dist/`. It type-checks and tests the browser adapters before bundling the app and local document parser resources.

Serve the repository in a separate terminal to preview the static output:

```sh
python3 -m http.server 4190 --bind 127.0.0.1
npm --prefix sites run test:ui
```

The Ego Browser check covers linked Mac and iPhone playback, the fixed header and protection against skipping feature scenes. It checks mobile layout in eight website languages, preference persistence, the download page, one-click reader return and a legacy guide link. Use `test:home` to limit the run to the marketing and download pages and `test:manual` to verify the existing guides.

`LEXICUE_STATIC_URL` overrides `http://127.0.0.1:4190/sites/dist/`. `LEXICUE_EGO_SPACE` and `LEXICUE_EGO_PAGE` reuse an existing browser task. The manual check also accepts `LEXICUE_QA_LOCALES`, `LEXICUE_QA_THEMES`, `LEXICUE_QA_WIDTHS` and `LEXICUE_QA_HEIGHT`.

## Guide and README illustrations

The four root README files use screenshots under `sites/public/media/readme/`. Build the website and serve the static output as shown above. Run `node sites/scripts/readme-assets.mjs` with Ego Browser from the same checkout, then regenerate the four README files. The capture script uses the app components in the local browser experience, with original sample materials and no personal data. The manifest records the source revision and screenshot dimensions.

Guide screenshots live at:

```text
sites/public/media/current/{en,zh,ja,de}/{scene}-{ocean,midnight}-{desktop,mobile}.webp
```

Scenes are `materials`, `reading`, `lookup`, `saved`, `recall` and `settings`. Desktop images are 1280×850; mobile images are 390×844. Guide illustrations select the matching language, theme and viewport. Social previews use the reading screenshot. They are documentation illustrations, not a substitute for the live Workspace.

To refresh guide illustrations, start a dedicated product frontend and the disposable reading test bridge from `scripts/ui-reading-support.mjs`. Set `LEXICUE_READING_BRIDGE_INFO` to its info JSON (`temporary: true`) and `LEXICUE_UI_URL` to that frontend’s local URL, then run:

```sh
node sites/scripts/current-assets.mjs
```

The generator requires Ego Browser, the product test bridge and both dependency sets. It writes compressed images plus a manifest recording revision, dimensions and isolation scope. It refuses non-disposable bridges and remote frontends. `LEXICUE_ASSET_LOCALES`, `LEXICUE_ASSET_THEMES`, `LEXICUE_ASSET_DEVICES` and `LEXICUE_ASSET_SCENES` select a refresh subset. Existing TaskSpace/Page variables are also supported.

## Archived films and publication

`Sandbox.tsx`, `Scene.tsx`, `DocumentPlayer.tsx` and the older film/asset scripts remain available for historical video projects. Their vocabulary states, scheduled reviews, statistics and baseline flows describe an earlier product. They do not power the current Workspace. Do not regenerate current illustrations with archived GIF/guide capture commands. See [asset licenses](ASSET-LICENSES.md) for provenance.

Commit the website sources, public assets and generated root README files. GitHub Actions rebuilds the ignored `sites/dist/` directory and publishes it to GitHub Pages for the `main` branch. The workflow also supports a manual run from `main`. Set the Pages publishing source to **GitHub Actions** in the repository settings. The Marketing workflow verifies the deployed download pages and installer URLs. The public Windows and Android release workflow calls Marketing after publishing. A manually published app release also triggers it. Run Marketing from main to resynchronize the same public links if a deployment is interrupted.
