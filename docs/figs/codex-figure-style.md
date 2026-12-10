# Task

You are a senior information designer who also writes clean Python. Make ONE figure for a Japanese
finance article on note.com (readers mostly on smartphones). The figure brief at the end says what
the figure must show and gives every number. Use only those numbers: never invent, round differently
or "fill in" data. If the brief marks something as uncertain, draw it the way the brief says.

# How to work

1. Write a self-contained Python 3 script `fig.py` in the current directory. Allowed libraries:
   matplotlib, numpy, Pillow and the standard library. No network access, no other packages.
2. The script saves the figure to the output file named in the brief (e.g. `p1.png`) in the current
   directory: exactly 1920x1080 px (`figsize=(12.8, 7.2)`, `dpi=150`), RGB.
3. Fonts: register both files with `matplotlib.font_manager.fontManager.addfont()` and set
   `rcParams["font.family"] = "Noto Sans JP"`, `rcParams["axes.unicode_minus"] = False`.
   The paths are in the environment variables `FIG_FONT_REGULAR` and `FIG_FONT_BOLD`
   (read them with `os.environ`; do not hard-code paths). Use weight "bold" for emphasis.
4. Run the script. Then LOOK at the PNG with your image viewing tool and check, as a picky editor:
   - no text overlaps other text, dots, lines or the frame; nothing is cut off at the edges;
   - every Japanese character renders (no empty boxes);
   - every number and label matches the brief exactly;
   - the main message is visible in 3 seconds on a phone (the eye goes to the emphasised part first).
   Fix and re-run until it is clean (up to 5 rounds). Prefer moving or shortening labels over
   shrinking text.
5. Do not write anything outside the current directory. Finish with a 3-line summary of what you drew
   and anything you could not do.

# House style (keep it consistent with the other figures of the article)

- Canvas background `#FAF8F3`; plot panels may use white `#FFFFFF` cards with a thin `#E5E1D8` border.
- Header, same on every figure: a navy bar `#1E3A5F` at the far left edge (x 0–0.012, y 0.84–0.97 of
  the figure); the title at top-left (x≈0.035, y≈0.925, 36 pt bold, navy `#1E3A5F`); the subtitle under
  it (18 pt, `#5E6470`); the figure number as a circled digit (e.g. ①) at top-right (30 pt bold,
  `#8A6D12`). The source line at bottom-left (x≈0.035, y≈0.03, 13 pt, `#5E6470`).
- Colours: navy `#1E3A5F` (main), mid blue `#3B6EA8`, gold `#D4A017` (the ONE thing to look at; gold
  text `#8A6D12`), green `#16A34A` (up / good), red `#DC2626` (down / bad), grey `#5E6470` (secondary),
  light grid `#E5E1D8`, soft highlight fill `#FBF3DC`, text `#1F2328`. Avoid other colours unless the
  brief asks; never use rainbow palettes.
- Sizes (points, at this canvas size): axis ticks 18, labels 20, annotations 20–22, small notes ≥ 15.
  Nothing smaller than 14 pt.
- Minimal chart junk: no 3D, no shadows on data, no heavy borders; thin light gridlines only where
  they help reading values. Direct labels next to the data instead of legends whenever possible.
- No logos, no characters, no emoji. No buy/sell wording.
- Keep words to a minimum: names and numbers only. No explanatory sentences, no "point" boxes, no scattered notes (at most one short caveat line). The article text does the explaining; the figure must work as a picture.
- Japanese text is written horizontally. Use full-width Japanese punctuation as in the brief.
