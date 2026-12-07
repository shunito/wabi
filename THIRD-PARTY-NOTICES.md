# Third-Party Notices

Wabi CSS is licensed under the MIT License (see [LICENSE](./LICENSE)).
It includes material from the third-party projects listed below. Their
copyright and permission notices are reproduced here as their licenses require.

## Pico CSS

- Project: <https://picocss.com/> — <https://github.com/picocss/pico>
- Version used as the base: v1.5.x (v1.5.8 / v1.5.9, April 2023)
- License: MIT

Wabi CSS started in 2023 as a modified copy of the Pico CSS v1.5 Sass sources.
Much has been rewritten or added since, but portions of `scss/` — and therefore
of the compiled `dist/wabi.css` and `dist/wabi.min.css` — are still derived
from Pico CSS: the file layout under `scss/content/`, `scss/components/`,
`scss/layout/` and `scss/utilities/`, many custom property names (for example
`--primary`, `--spacing`, `--form-element-*`, `--card-*`), and selectors and
declarations for typography, forms, buttons, code, tables, cards, navigation,
accordions, dropdowns, modals, progress bars, loading indicators and tooltips.
`public/js/minimal-theme-switcher.js` (shipped as
`dist/js/minimal-theme-switcher.js`) began as Pico's "Minimal theme switcher"
example and has since been rewritten.

```
MIT License

Copyright (c) 2019-2023 Pico

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## normalize.css

- Project: <https://github.com/necolas/normalize.css>
- License: MIT

The Pico CSS sources state that their element reset rules are based on
normalize.css v8.0.1 and sanitize.css v13.0.0. Some of those rules remain in
the Pico-derived parts of `scss/content/` (for example in `_form.scss`,
`_button.scss` and `_typography.scss`) and in the compiled CSS.

```
The MIT License (MIT)

Copyright © Nicolas Gallagher and Jonathan Neal

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Iconoir

- Project: <https://iconoir.com/> — <https://github.com/iconoir-icons/iconoir>
- License: MIT

The built-in UI icons are Iconoir icons embedded as SVG data URIs, with path
data optimized and stroke widths adjusted in places: the `--icon-*` custom
properties in `scss/theme/_default.scss` and `scss/theme/_dark.scss`, the
banner icons in `scss/components/_banner.scss`, and the external-link and
download link icons in `scss/content/_typography.scss`. They are part of the
compiled `dist/wabi.css` and `dist/wabi.min.css`. The documentation site also
uses Iconoir icons as inline SVG.

```
MIT License

Copyright (c) 2021 Luca Burgio

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## sanitize.css

- Project: <https://github.com/csstools/sanitize.css>
- License: CC0 1.0 Universal (public domain dedication; no notice required)

`scss/foundation/_reset.scss` and `scss/foundation/_reduce-motion.scss` are
adapted from sanitize.css v13.0.0. Credited here as a courtesy.

## Documentation assets (not part of the npm package)

- `public/img/aleksandar-jason-a562ZEFKW8I-unsplash-2000x1000.jpg` — photo by
  Aleksandar Jason on [Unsplash](https://unsplash.com/photos/a562ZEFKW8I),
  used in the documentation and demo pages under the
  [Unsplash License](https://unsplash.com/license).
