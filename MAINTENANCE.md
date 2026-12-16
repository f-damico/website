# Editing the website

The new homepage is assembled from short HTML files. To change one sentence in the story, edit `site/sections/story.html`. The Python build produces `public/index.html`. GitHub Pages serves the files in `public/`. The browser runs the simulations when someone opens the page.

## Where to make changes

| Change | Edit in the repository |
| --- | --- |
| Name, contact links, navigation | `site/sections/header.html`. The visible label is inside `<span>`. Update `href`, `title` and `aria-label` as appropriate. For a new email address search the whole `site/` folder for the old one. |
| Chapter headings, paragraphs, timeline | `site/sections/story.html`. Keep the anchors and the seven labels in the same order. The question is in `#question`. |
| Model notes and accessible diagram descriptions | `notes` and `desc` in `site/assets/reader.js`. Their array positions follow the seven chapters, starting at zero. |
| Research, publications, career, talks or teaching | The matching HTML file in `site/sections/`. |
| PDF CVs | Replace `docs/CV_english.pdf` or `docs/CV_italian.pdf` under the same name. The CV dialog reuses both links from `career.html`. |
| Titles in search and browser tabs, footer, section order | `site/index.html`. A placeholder such as `{{career}}` inserts one file. |
| Colours, spacing, fonts and mobile layout | `site/assets/styles.css`. The canvas uses its own `red`, `paper` and `ink` values near the top of `scenes.js`. The fonts and their licences are embedded in `fonts.css`. |
| Physical parameters and recall rule | `site/assets/physics.js` |
| Drawings, text generation, animation timing | `site/assets/scenes.js` |
| Scrolling, chapter selection, publication filters and pause | `site/assets/reader.js` |
| Copying additional file types or supporting another old URL | `scripts/build_site.py` |
| Deployment, checks and scheduled refresh | `.github/workflows/publish.yml` |

The old `.qmd` files, `_quarto.yml`, `_site/` and `.quarto/` remain in Git for reference. Editing them will not change the new homepage. The build always regenerates `public/`. Put permanent edits in the source files.

### Preview a change

From the repository root, run these commands in Windows PowerShell. On macOS or Linux substitute `python3` for `py -3`.

```powershell
py -3 scripts/build_site.py
py -3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

Open [the local site](http://127.0.0.1:8000/). Use a second terminal in the same folder to rerun the build command after saving an edit, then refresh the page. Press Ctrl+C in the server terminal when done. A normal preview needs only Python 3.9 or later. A direct double-click on `site/index.html` shows unexpanded placeholders.

### Add a publication

1. In `site/sections/publications.html` duplicate a complete `<details class="paper">…</details>` inside `#paperlist`. Its position determines the display order. Keep `open` on just the first paper.
2. Give the entry a new, stable ID. For a BibTeX entry with key `d2025implicit`, the matching HTML ID is `ref-d2025implicit`. A URL ending in `#ref-d2025implicit` will open it directly.
3. Set `data-topics` to one or more space-separated filter names. The supported names are `memory`, `attention`, `scaling`, `optimization` and `dynamics`. To add a category, add a matching `data-filter` button.
4. Edit the year, title, author line, summary and links. If there is no summary, omit that paragraph. Preserve `target="_blank" rel="noopener"` on external links.
5. For a publication to be included in the old collaborator directory through its BibTeX entry, also add it to `publications.bib`. Its key must match the new HTML ID after `ref-`. The curated homepage list and the automated directory are separate.

A shortened example from the site follows.

```html
<details class="paper" id="ref-d2025implicit" data-topics="scaling dynamics">
  <summary>
    <small>ICLR · 2026</small>
    Implicit bias produces neural scaling laws in learning curves, from perceptrons to deep networks
  </summary>
  <p class="by">Francesco D’Amico, Dario Bocchi, Matteo Negri</p>
  <div class="refs">
    <a href="https://arxiv.org/abs/2505.13230" target="_blank" rel="noopener">Read paper</a>
  </div>
</details>
```

### Add a talk, a poster or a thesis

For slides, put the PDF in `files/talks/YYYY/`. In `site/sections/talks.html` copy a complete `<article>` under the appropriate year. Update the title, venue, date and link. For a new year copy a `<details class="paper year">` block and change its ID and summary. The build copies `files/talks/` recursively. Prefer simple filenames without spaces.

A link such as `href="files/talks/2026/Tutorial_GPT.pdf"` starts from the published homepage. A leading slash would start from the domain root and lose the `/website/` prefix. Filenames are case-sensitive on Pages.

For supervision, duplicate the existing thesis article in `site/sections/teaching.html`. Keep the role accurate. For a new PDF outside the current download folders add it to the build's media list as well. Anything in the published folder can be downloaded publicly.

### Publish a small edit later

For a single text change, open the relevant source on GitHub, use the pencil icon, edit, then choose **Commit changes**. Create a branch and pull request if you want to review the change first. Merging into `main` triggers publication.

For local changes start from an up-to-date main branch with a clean working tree. This example changes only the story.

```bash
git switch main
git pull --ff-only
git switch -c update-story
```

Edit the file, rebuild, preview it and then run the following.

```bash
git add site/sections/story.html
git diff --cached
git commit -m "Update the learning chapter"
git push -u origin update-story
```

Open a pull request into `main`. For a talk, stage both the HTML and the new PDF. Avoid committing `public/`. The workflow builds it from source each time.

## How scrolling drives the figures

The fixed header and the sticky scene use CSS. The seven anchor positions in `story.html` sit one scroll interval apart. The `--step` variable in `styles.css` controls the distance between them. The animation uses the browser's normal scroll position. The timeline links use ordinary page anchors, so a reader can jump directly to a chapter.

1. `reader.js` measures the anchors. Its `move()` converts the current position into a continuous `phase` between 0 and 6. The nearest whole number selects the text. A separate variable, `furthest`, remembers which labels have appeared.
2. `frame()` advances the clock while the scene is visible and motion is enabled. Scrolling controls the transitions. The clock runs the demonstration inside each chapter. Pause freezes that clock. Reduced-motion mode starts paused.
3. `scenes.js` calls `draw()`, which selects the grid, network, generation, flight or moving ring and blends their positions. The scene uses a Canvas 2D context. The heading and values remain ordinary HTML.
4. `physics.js` receives arrays of spins and returns states and observables. It has no drawing code. Readers do not need Python, a GPU or a connection to an AI service.

### From the five spins to the two macroscopic models

**Spins.** The `examples` array in `scenes.js` contains the central spin followed by its four neighbours. The simulated external signal sets all five. Couplings follow the local update `Jᵢⱼ ← 0.72 Jᵢⱼ + 0.28 sᵢsⱼ`. This illustrates a microscopic training rule. The subsequent ferromagnet uses fixed uniform bonds.

**Macroscopic.** The width and height in `prepareGrid()` determine a common grid. Orange represents +1, white represents −1. `ising()` performs random single-site heat-bath updates on a periodic square lattice. Each sweep makes N update attempts. The small positive field selects the orange phase. The measured signed magnetization is `m = Σᵢ sᵢ / N`. Energy per spin is `−(J Σ⟨ij⟩ sᵢsⱼ + h Σᵢ sᵢ) / N`, counting every bond once. The field contribution allows values below −2. The trace can fluctuate.

**The handover.** While scrolling, the same sites are gradually overwritten with a corrupted cue. The cell spacing, canvas and colours stay fixed. This is an externally imposed transition between models. The observable switches at phase 1.5. The numerical energy scales on either side correspond to different Hamiltonians.

**Learning.** `images()` rasterizes three shapes into ±1 arrays. In order they are the swallow, ringed planet and sailboat. The measured Mattis overlaps are `mμ = Σᵢ ξᵢμ sᵢ / N`. At perfect recall the corresponding overlap is 1. The other overlaps can remain large because the silhouettes share white background pixels. They are signed correlations and need not sum to one.

The Hopfield network retains the projection rule from the sketch. `hopfield()` constructs orthonormal columns Q spanning the stored images, sets `W = QQᵀ − diag(QQᵀ)` and updates one spin at a time according to its local field. For three independent patterns, `E/N = −sᵀWs/(2N) = (3 − ‖Qᵀs‖²)/(2N)`. The low-rank implementation avoids storing N² couplings. It computes the overlaps using the original images. Energy decreases or stays constant during spontaneous recall. It can rise while the next noisy cue is loaded.

**Deep through Intelligence.** The layers, example sentence, token probabilities and flight decisions are illustrative sequences. To change the sentence, keep `wordList`, the highlighted `route`, the sentence in `generation()` and the `words`, `alt` and `probs` arrays consistent. The closing circle is drawn in `wide()`. The italic question is HTML, so it remains selectable by assistive technologies.

### Parameters worth trying

| Goal | Setting | Effect |
| --- | --- | --- |
| Slower domain growth on screen | `timing.ordering` in `scenes.js`, currently 10 | Spreads the same sweeps over more seconds. |
| Change the physics | `beta`, `field`, `sweeps` in `physics.js` | Increasing β lowers temperature. With zero field the final sign can change or domains can persist. |
| More corrupted cues | `noise` in `physics.js`, currently 0.29 | Independent flip probability. Large values can prevent recall. |
| Hold each clean image longer | Increase both `timing.nextCue` and `timing.trial` by the same amount | Preserves the time spent loading the next image. Keep the times in increasing order. |
| Replace one shape | `images()` in `scenes.js` | Use a filled SVG path in the existing 112 × 86 coordinate system. Keep three independent shapes. The swallow path also appears in the flight scene. |
| Change the density of both grids | `step` in `prepareGrid()` | One shared definition keeps both chapters aligned. More pixels increase the simulation workload. |

After changing parameters, check the notes in `reader.js` and run `node tests/physics.cjs` if Node.js is installed. The tests compare the optimized energies with independent calculations on small systems. Some expectations, such as a strongly positive final magnetization, depend on the chosen parameters.

## What GitHub runs

The workflow in `.github/workflows/publish.yml` has three jobs. A pull request runs `check`. On `main`, `build` runs the existing directory generator, builds the static site and uploads `public/`. The `deploy` job uses the GitHub Pages environment to release it. Only the files copied to `public/` are served by Pages. Your source repository is independently public.

A normal push uses the stored Scholar snapshot. The existing Sunday 22:00 Europe/Rome schedule requests fresh directory data with the repository secret `SERPAPI_KEY`. The existing Quarto setup provides Pandoc to that script. The homepage itself has no Quarto runtime and does not request Scholar data. A manual run defaults to the saved snapshot. Enable the refresh box only if you intend to query the service. The secret stays in GitHub Actions.

`publications.html#collaborators` still opens the directory. `publications.html#refs` and individual `#ref-…` links lead to the homepage bibliography. `about.html`, `talks.html`, `tutoring.html` and `projects.html` take readers to the new home, talks, teaching and career respectively. The old project PDF paths are still served.
