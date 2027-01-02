# Third party notices

The code that reaches a user of pickman is written in this repository. The two fonts that ship with
it, Inter and JetBrains Mono, are the work of others, cut to fewer letters. Every project whose
files, values or code stand here has a section below with its notice. One section per project; a
later ticket appends its own and leaves the others as they are.

## beUI

pickman's look and motion follow beUI (https://beui.dev, the clone read at commit `0820a35`
of 2026-12-25). No code was copied: the values below were read out of it, measured and written
again, and several were changed, mostly to reach the contrast minimums of WCAG 2.2 level AA.
What was read, and where it stands today, is written down in
`docs/specs/2026-12-26-ui-kit-foundation/research/beui-style.md`.

### Which values come from beUI

- **Colours** (`design/tokens/light.tokens.json`, `dark.tokens.json`): the monochrome
  palette, read from beUI's OKLCH values and written as sRGB. Page `#fcfcfc` and `#151515`,
  card `#f5f5f5` and `#1c1c1c`, text `#0b0b0b` and `#f2f2f2`, the hairlines at 6% and 12% in
  light and 5% and 10% in dark, the accent `#171717` and `#f5f5f5`, and the status colours
  `#ee343b`, `#00be6a` and `#f9a300`. Changed here: `mutedForeground` (`#626262` and
  `#989898`) and `outline` (`#7e7e7e` and `#7a7a7a`) were darkened or lightened until they
  reach 4.5:1 and 3:1 on every surface, and the text and line versions of each family are
  derived by the accent rule instead of being given by hand.
- **Type** (`design/tokens/base.tokens.json`): the scale display 48/48/600, title 30/36/500,
  heading 20/28/500, subheading 16/24/500, body 14/20/400, caption 12/16, micro 11/16/500 and
  code 13/20/400, with tracking -0.025em on the headings. Inter and JetBrains Mono are the
  families; beUI's third family, Plus Jakarta Sans, is not used.
- **Radii and control heights**: 6 for the checkbox, 8 for rows, 16 for panels and cards, 24
  for large containers, pills for every other control; the concentric rule inner = outer minus
  the gap; heights 32, 40 and 48. The touch heights 40, 48 and 56 are pickman's own.
- **Shadows**: `0 8px 24px -8px` black at 16% for what floats, beUI's soft panel shadow, and
  `0 25px 50px -12px` black at 25% for dialogs, the one its MorphingModal carries. Changed here:
  these two are the whole set, where beUI's code gives several floating surfaces a shadow of
  their own — the centre dialog `0 25px 25px` black 15%, the bottom sheet the two layers
  `0 20px 25px -5px` and `0 8px 10px -6px` black 10%, the morph popover `0 10px 18px` black 14%,
  the Switch thumb two more — and gives a toast none at all; here a card from the bottom carries
  the dialog shadow, a toast the panel one, and nothing stacks two layers, because every value
  has to reach all three platforms as one token and egui has to approximate each soft shadow
  itself.
- **Curves**: `cubic-bezier(0.16, 1, 0.3, 1)` for entering and leaving, and
  `cubic-bezier(0.77, 0, 0.175, 1)` for loops. The colour curve
  `cubic-bezier(0.4, 0, 0.2, 1)` comes from the theme of Tailwind CSS, which beUI uses and which has a
  section of its own.
- **Springs**, as stiffness / damping coefficient / mass: press 500 / 30 / 0.6,
  swap 460 / 30 / 0.55, glide 360 / 32 / 0.6 (beUI's `SPRING_LAYOUT`), pill 245 / 36 / 1.2
  (its tabs indicator), unroll 685.4 / 46.1 / 1 (its select, computed from duration and
  bounce), panel 420 / 40 / 0.5, and sheet 380 / 40 / 0.8 (from beui-native,
  which has a section of its own).

### Notice

```text
MIT License

Copyright (c) 2026 Saurabh Chauhan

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

## Inter

The font Inter 4.1 by Rasmus Andersson (https://github.com/rsms/inter), cut to Latin, Greek and Cyrillic with general punctuation and
currency signs, ships in `@pickman/svelte`, `pickman` and `pickman-tokens`. `design/fonts/README.md`
says what was left out, and the licence lies beside the font in each package.

### Notice

```text
Copyright (c) 2016 The Inter Project Authors (https://github.com/rsms/inter)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL

-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION AND CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

## JetBrains Mono

The font JetBrains Mono 2.304 by JetBrains (https://github.com/JetBrains/JetBrainsMono), cut to Latin, Greek and Cyrillic with general punctuation and
currency signs, ships in `@pickman/svelte`, `pickman` and `pickman-tokens`. `design/fonts/README.md`
says what was left out, and the licence lies beside the font in each package.

### Notice

```text
Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

## TypeScript

`tools/patches/typescript@7.1.2.patch` changes one branch in a file of the TypeScript compiler
(https://github.com/microsoft/TypeScript) for the machines that check this repository, and quotes six
lines around it. It reaches no user of pickman. Copyright (c) Microsoft Corporation, licensed under
the Apache License, Version 2.0: https://www.apache.org/licenses/LICENSE-2.0

## beui-native

beUI for React Native is a project of its own (https://github.com/starc007/beui-native, the clone read at
commit `2398ef9` of 2026-12-20). No code was copied. Two things were read out of it, both for the cards
that come from the bottom of a phone:

- **The spring `sheet`**, 380 / 40 / 0.8 as stiffness / damping coefficient / mass. It is the one of
  beui-native's bottom sheet, and stands in `design/tokens/base.tokens.json`.
- **When a drag closes a card**: after 110 px, or when it ends faster than 900 px/s.
  beui-native's MorphingModal has these two values. Here they are `dragCloses` and `dragSpeed` in the
  contracts of Dialog, Select and Combobox, in `design/components/`.

### Notice

```text
MIT License

Copyright (c) 2026 beUI and Saurabh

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

## Flutter

`flutter create` of Flutter (https://github.com/flutter/flutter) wrote the programs that start the Flutter
gallery: `flutter/gallery/android/`, `flutter/gallery/ios/` and `flutter/gallery/windows/`. Most of their
files still stand as its template has them. They belong to the gallery alone and reach no user of the
package `pickman`.

### Notice

```text
Copyright 2014 The Flutter Authors. All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

    * Redistributions of source code must retain the above copyright
      notice, this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above
      copyright notice, this list of conditions and the following
      disclaimer in the documentation and/or other materials provided
      with the distribution.
    * Neither the name of Google Inc. nor the names of its
      contributors may be used to endorse or promote products derived
      from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

The icons and launch images for iOS and Windows come from the package `flutter_template_images` 5.0.0. Its
licence has the same text below this line:

```text
Copyright 2013 The Flutter Authors. All rights reserved.
```

## Tailwind CSS

beUI is written with Tailwind CSS (https://github.com/tailwindlabs/tailwindcss, its theme read in version
4.3.5). No code was copied. These values came here through beUI and are values of that theme. They stand in
`design/tokens/base.tokens.json`:

- **The curve of a colour**, `cubic-bezier(0.4, 0, 0.2, 1)`, which the theme gives to every transition
  without one of its own.
- **The shadow of a dialog**, `0 25px 50px -12px` black at 25%, which is its `--shadow-2xl`.
- **The type**: the sizes with their line heights 12/16, 14/20, 16/24, 20/28, 30/36 and 48/48, which are its
  `--text-xs`, `--text-sm`, `--text-base`, `--text-xl`, `--text-3xl` and `--text-5xl`, and the tracking of
  -0.025em, which is its `--tracking-tight`.

### Notice

```text
MIT License

Copyright (c) Tailwind Labs, Inc.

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

## Oklab

The kit works out the colours of an accent in Oklab, the colour space of Björn Ottosson
(https://bottosson.github.io/posts/oklab/). The constants that turn sRGB into it and back are his. They
stand in `web/svelte/src/behavior/accent.ts`, `flutter/pickman/lib/src/behavior/accent.dart` and
`rust/crates/behavior/src/accent.rs`.

### Notice

He gives his code to the public domain, and under this licence to whoever cannot use that
(https://bottosson.github.io/misc/License.txt):

```text
Copyright (c) 2020 Björn Ottosson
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
