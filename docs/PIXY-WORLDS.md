# First Light 2 · Six worlds

On **Today**, choose **Themes**. In a practice room, select **道** in the Stillpoint logo to open the same controls. You can change the light with a piece still selected. A running clock keeps counting.

Each of the six chess pieces gets one world. Follow the winged light from **Today** into **Pixy Studies**, **Opening Dojo** and **Master Games**. Each room has its own illustration. The board stays clear.

| Theme | Today | Studies | Dojo | Masters |
| --- | --- | --- | --- | --- |
| Red Light | [Knight at the eclipse](../public/art/eclipse.webp) | [Rook](../public/art/rook.webp) | [Grove](../public/art/grove.webp) | [Queen](../public/art/queen.webp) |
| Neon Dao | [Rain dragon and glass rook](../public/art/indigo/hero.webp) | [Study](../public/art/indigo/pixy.webp) | [Dojo](../public/art/indigo/openings.webp) | [Masters](../public/art/indigo/masters.webp) |
| Lavender Paper | [Paper crane and folded bishop](../public/art/paper/hero.webp) | [Study](../public/art/paper/pixy.webp) | [Dojo](../public/art/paper/openings.webp) | [Masters](../public/art/paper/masters.webp) |
| Forest Quiet | [White stag and mossy pawn](../public/art/forest/hero.webp) | [Study](../public/art/forest/pixy.webp) | [Dojo](../public/art/forest/openings.webp) | [Masters](../public/art/forest/masters.webp) |
| Ember Study | [Sleeping fox and walnut queen](../public/art/ember/hero.webp) | [Study](../public/art/ember/pixy.webp) | [Dojo](../public/art/ember/openings.webp) | [Masters](../public/art/ember/masters.webp) |
| Cosmic Aletheia | [Starlit whale and lapis king](../public/art/cosmos/hero.webp) | [Study](../public/art/cosmos/pixy.webp) | [Dojo](../public/art/cosmos/openings.webp) | [Masters](../public/art/cosmos/masters.webp) |

## Make the board your own

- **Quiet view** hides the artwork, including the previews. It keeps your palette. You can switch it back on this device with **Show artwork** on Today.
- **Larger text** and **Reduce motion** work independently. You can keep the illustrations with both on.
- **Board controls** explains the keyboard. Use the arrow keys to explore. Enter or Space selects a square. On a standard board, Tab then visits legal destinations. Enter or Space plays the move. Escape cancels the selection.
- A **dot** means a move, a **ring** means a capture and **corners** mark the last move. Discs and blindfold training deliberately withhold destination hints.
- **Data & Privacy** also offers reading fonts and the full theme list. Settings stay on this device. Once the offline cache is ready, you can change all six themes offline.

## Take the art book offline

Download [Stillpoint • Six Worlds](https://github.com/RavenSeldon/stillpoint-chess/releases/download/first-light-2-six-worlds/Stillpoint-Six-Worlds.html) and open it in your browser. Each painting opens on its own. Use Previous and Next or the left and right arrow keys. Escape brings you back to the gallery.

To reproduce the file from this checkout, run `npm run artbook`. The single file at `artifacts/Stillpoint-Six-Worlds.html` embeds all 24 illustrations, their descriptions, Fraunces and its licence. The separate download keeps a second copy of the pictures out of the trainer’s offline cache. With dependencies and Playwright’s Chromium and WebKit installed, `npm run test:artbook` rebuilds the file and checks it offline in both browsers.

## Artwork and source prompts

Ben Amuwo directed the Galactic Pixy Chess expansion. OpenAI ImageGen generated the five new panoramas and five three-scene sheets. Each sheet was split into three WebP files for the practice rooms. [Red Light](RED-LIGHT.md) has the original four illustrations and prompts. The playing pieces are [Cburnett SVGs](../THIRD_PARTY_NOTICES.md).

<details>
<summary>Neon Dao</summary>

### Today

```text
Create a completed ultra-wide 3:1 LANDSCAPE panoramic illustration for a sophisticated chess game. No text or UI. Immersive world-class key art, a quiet moment full of magic and joy. Entire LEFT 46 percent is calm, nearly empty, continuing naturally into the distance for typography to be added later. All action on the RIGHT HALF. Place the main chess piece on its base centered at x=75%, y=51% of the canvas. Whole object clearly visible from top to bottom, about 68 percent of the height of the picture, no cropped top, with a clean strong silhouette. Its tiny companion, a friendly glowing speck with four gossamer firefly wings, is nearby at x=63%. One graceful movement of light connects them. No people, no lettering, no glyphs, no cutaway, no logo, no watermark, no borders, no extra pieces. Neon Dao. A Tokyo night, moody and ALIVE. A single monumental glossy translucent obsidian chess ROOK with precise stepped castellation, round pedestal, electric cyan interior and luminous pink edge, rising from a futuristic black glass chessboard in falling rain. A translucent cyan dragon of water, whiskers trailing like fiber optics, is suspended mid-leap in a single arc behind and around the rook, its head turning curiously to the tiny hot pink winged light. Droplets like crystal suspended in the air. In the background a rainy nocturnal futuristic harbor with floating maglev trains and a few cyan and fuchsia skyscraper reflections tapering into deep black to the left. Low camera, rain-ripple reflections, luscious stylized anime film still with hand-painted details, sophisticated high-gloss lacquer and warm heart. Emphatic near BLACK and bright turquoise with touches of hot pink. Keep left half ink black with dim distant reflections. No ads or readable neon signage.
```

### Pixy Studies, Opening Dojo and Master Games

```text
Create ONE square illustrated triptych asset sheet for an elegant adult fantasy chess game. A perfectly SQUARE image divided edge-to-edge into exactly THREE equal-height horizontal landscape strips stacked from top to bottom. Every strip 3:1. Separate clean scenes which I will split exactly at 1/3 and 2/3 height. NO frame NO gutters NO borders NO labels NO letters or symbols anywhere. Keep each main subject fully inside its own row. All 3 scenes in this same world, with DIFFERENT compositions, vivid tactile art direction and magical light. The main subject of each sits on the RIGHT at x=74% width and halfway up that row, in the middle 70% of its height. Leave the LEFT 45% very quiet, empty atmospheric space. Put a tiny jewel-bright four-winged pixie light near the main subject in each scene. No humans. No text. Neon Dao, nocturnal futuristic Japanese port city under the rain. Gorgeous hand painted cinematic anime lighting. Inky black, turquoise and bright fuchsia reflections on wet surfaces, humming with life, but very BLACK and airy on the left of each.
TOP: A bright pink origami neon butterfly unfolds over a glossy cyan glass chess PAWN on a black go board of glowing squares, concentric rain ripples and bokeh city lights.
MIDDLE: A luminous neon cyan martial arts dojo pavilion on a bridge with upside down reflection in a dark canal, vivid pink wisteria above its graceful roofline, sci-fi towers beyond.
BOTTOM: A majestic black obsidian chess KNIGHT piece with glowing mane, statue illuminated by hot pink and cyan motes, high above a busy night train and a strange distant city beneath a bold magenta moon.
```

</details>

<details>
<summary>Lavender Paper</summary>

### Today

```text
Create a completed ultra-wide 3:1 LANDSCAPE panoramic illustration for a sophisticated chess game. No text or UI. Immersive world-class key art, a quiet moment full of magic and joy. Entire LEFT 46 percent is calm, nearly empty, continuing naturally into the distance for typography to be added later. All action on the RIGHT HALF. Place the main chess piece on its base centered at x=75%, y=51% of the canvas. Whole object clearly visible from top to bottom, about 68 percent of the height of the picture, no cropped top, with a clean strong silhouette. Its tiny companion, a friendly glowing speck with four gossamer firefly wings, is nearby at x=63%. One graceful movement of light connects them. No people, no lettering, no glyphs, no cutaway, no logo, no watermark, no borders, no extra pieces. Lavender Paper. LIGHT, luminous, a handmade paper sculpture diorama photographed in soft daylight. A single beautiful tall, unmistakable faceted origami chess BISHOP with the characteristic diagonal notch in the pointed head, several subtle folds, on a wide stepped circular chess-piece base. Tones of violet and white. On the right fold an enchanting world out of deckled mulberry paper: a flying origami crane in lavender ink curves down toward an amethyst winged sparkle by the bishop. Tiny mauve petals and embossed gold veins, layered cutout hazy lilac Japanese mountains behind, a pale warm apricot round sun, a flowering wisteria branch reaching in from the upper right. Soft pale lavender and white chess squares in the foreground. Exquisite paper shadows, subtle paper grain, tangible premium studio craft, Japanese paper art. Keep the left half nearly BLANK IVORY WHITE with a subtle hint of lilac wash. Soft serene sophisticated high-key daylight.
```

### Pixy Studies, Opening Dojo and Master Games

```text
Create ONE square illustrated triptych asset sheet for an elegant adult fantasy chess game. A perfectly SQUARE image divided edge-to-edge into exactly THREE equal-height horizontal landscape strips stacked from top to bottom. Every strip 3:1. Separate clean scenes which I will split exactly at 1/3 and 2/3 height. NO frame NO gutters NO borders NO labels NO letters or symbols anywhere. Keep each main subject fully inside its own row. All 3 scenes in this same world, with DIFFERENT compositions, vivid tactile art direction and magical light. The main subject of each sits on the RIGHT at x=74% width and halfway up that row, in the middle 70% of its height. Leave the LEFT 45% very quiet, empty atmospheric space. Put a tiny jewel-bright four-winged pixie light near the main subject in each scene. No humans. No text. Lavender Paper. A luminous real handmade diorama on ivory paper, Japanese paper sculptures with delicately embossed ink and gold leaf details, pearl whites and violet gradients. Soft daylight. Left halves near blank cool white paper, no writing.
TOP: A faceted white paper origami chess ROOK on the right bank of an undulating lilac cut-paper sea, three tiny folded swallow silhouettes above, pale yellow sun.
MIDDLE: A delicate violet folded-paper mountain temple dojo among draping wisteria, concentric paper cutout misty hills and a stream of origami petals catching the light.
BOTTOM: A proud violet paper chess KNIGHT sculpture on an ivory base on a paper chessboard. Off to the right a thin gold crescent floating in the lavender sky and one tiny fluttering white crane.
```

</details>

<details>
<summary>Forest Quiet</summary>

### Today

```text
Create a completed ultra-wide 3:1 LANDSCAPE panoramic illustration for a sophisticated chess game. No text or UI. Immersive world-class key art, a quiet moment full of magic and joy. Entire LEFT 46 percent is calm, nearly empty, continuing naturally into the distance for typography to be added later. All action on the RIGHT HALF. Place the main chess piece on its base centered at x=75%, y=51% of the canvas. Whole object clearly visible from top to bottom, about 68 percent of the height of the picture, no cropped top, with a clean strong silhouette. Its tiny companion, a friendly glowing speck with four gossamer firefly wings, is nearby at x=63%. One graceful movement of light connects them. No people, no lettering, no glyphs, no cutaway, no logo, no watermark, no borders, no extra pieces. Forest Quiet. An enormous mossy chess PAWN, solitary and proud, classic smoothly spherical head, precisely carved serpentine green stone with subtle gold kintsugi veins, growing from an ancient checkerboard of mossy paving stones. A tiny honey-gold winged spark at its left drifting towards it. Behind the pawn, a magnificent luminous white fallow stag with fine antlers, its head lowered in profile toward the tiny light, partly concealed by lush tree ferns at the far right. Giant cedar forest at blue hour, soft mist-green shafts of light break through an overhead vault of leaves behind the pawn. A waterfall cascades into a reflecting pool. Dew on unfurling fern fronds, wild white wood anemones, very few golden fireflies. Deep black pine, malachite, jade, celadon, hints of warm ivory. Luminous oil and gouache with glorious botanical detail, quiet mythic scale and painterly depth. Entire left half falls into very deep shaded dark evergreen, barely visible misty trees.
```

### Pixy Studies, Opening Dojo and Master Games

```text
Create ONE square illustrated triptych asset sheet for an elegant adult fantasy chess game. A perfectly SQUARE image divided edge-to-edge into exactly THREE equal-height horizontal landscape strips stacked from top to bottom. Every strip 3:1. Separate clean scenes which I will split exactly at 1/3 and 2/3 height. NO frame NO gutters NO borders NO labels NO letters or symbols anywhere. Keep each main subject fully inside its own row. All 3 scenes in this same world, with DIFFERENT compositions, vivid tactile art direction and magical light. The main subject of each sits on the RIGHT at x=74% width and halfway up that row, in the middle 70% of its height. Leave the LEFT 45% very quiet, empty atmospheric space. Put a tiny jewel-bright four-winged pixie light near the main subject in each scene. No humans. No text. Forest Quiet. A lush, deep emerald ancient Japanese cedar forest. Magical wildlife oil painting with painterly gouache textures, pine black shadows, sage green mist, honey lights. Strong clear silhouettes. Each left side a very dark green, soft unfocused quiet.
TOP: A tiny golden glowing giant luna moth fluttering above a mossy little stone ROOK on a lily pad, in a pool of water surrounded by forest ferns and little mushrooms.
MIDDLE: An old secluded wooden mountain dojo on the RIGHT hidden under towering cedars with a gold glow inside. Stepping stones across a stream, layers of sunlit green fog.
BOTTOM: An ivory queen chess piece with a classic rounded crown standing on a chessboard clearing among moss and unfurling ferns in dawn light, a handsome little kingfisher with brilliant blue-green feathers perched on its crown.
```

</details>

<details>
<summary>Ember Study</summary>

### Today

```text
Create a completed ultra-wide 3:1 LANDSCAPE panoramic illustration for a sophisticated chess game. No text or UI. Immersive world-class key art, a quiet moment full of magic and joy. Entire LEFT 46 percent is calm, nearly empty, continuing naturally into the distance for typography to be added later. All action on the RIGHT HALF. Place the main chess piece on its base centered at x=75%, y=51% of the canvas. Whole object clearly visible from top to bottom, about 68 percent of the height of the picture, no cropped top, with a clean strong silhouette. Its tiny companion, a friendly glowing speck with four gossamer firefly wings, is nearby at x=63%. One graceful movement of light connects them. No people, no lettering, no glyphs, no cutaway, no logo, no watermark, no borders, no extra pieces. Ember Study. LIGHT, luminous honey morning at the end of autumn. An exquisite carved dark walnut Staunton chess QUEEN with a crisp coronet with rounded points, honey-amber resin and ornamental polished copper inlay on her pedestal. A little golden winged spark drifts over an open book of completely blank pages that turn into flowing autumn maple leaves swirling through sunlight. Beside and just behind the queen on the right a small elegant red fox curled up resting on leather-bound books, relaxed eyes half-open, its beautiful brush tail wrapped around it. Through a tall arched library window beyond is a rolling view of the sunlit saffron hills and slender cypresses in ocher light. Chessboard inlaid in a wooden desk, walnut and birch squares. Joyful detailed European storybook oil painting with touches of hand-printed warm copper etching, gorgeous warm autumn gold, caramel, burnt sienna, parchment cream. High key, airy and radiant. Entire left half is pale blank warm CREAM from soft window light with faint distant grain. No writing on book pages or spines.
```

### Pixy Studies, Opening Dojo and Master Games

```text
Create ONE square illustrated triptych asset sheet for an elegant adult fantasy chess game. A perfectly SQUARE image divided edge-to-edge into exactly THREE equal-height horizontal landscape strips stacked from top to bottom. Every strip 3:1. Separate clean scenes which I will split exactly at 1/3 and 2/3 height. NO frame NO gutters NO borders NO labels NO letters or symbols anywhere. Keep each main subject fully inside its own row. All 3 scenes in this same world, with DIFFERENT compositions, vivid tactile art direction and magical light. The main subject of each sits on the RIGHT at x=74% width and halfway up that row, in the middle 70% of its height. Leave the LEFT 45% very quiet, empty atmospheric space. Put a tiny jewel-bright four-winged pixie light near the main subject in each scene. No humans. No text. Ember Study. A refined warm autumn world of antique books, chess mastery and morning light. Honey, copper, burnt sienna and cream. Romantic lavish oil painting with luminous crisp copper engraving details. Left 45% of each very pale and lightly textured warm cream parchment. No readable words on the books.
TOP: A glowing amber glass pawN chess piece and tiny fiery maple leaf floating over the open blank book of a chess player on an old polished wooden desk in morning light, copper reflections.
MIDDLE: Beyond an arch, a hilltop temple with a sweeping curved roof and golden maple trees on a lake. A copper autumnal sunrise low on the water and a little old red footbridge.
BOTTOM: A beautiful ivory king chess piece crowned with a tiny cross on a wonderful patterned maple and walnut chessboard. A little tawny owl with amber eyes perching on old books just to its right, gorgeous warm library window lighting.
```

</details>

<details>
<summary>Cosmic Aletheia</summary>

### Today

```text
Create a completed ultra-wide 3:1 LANDSCAPE panoramic illustration for a sophisticated chess game. No text or UI. Immersive world-class key art, a quiet moment full of magic and joy. Entire LEFT 46 percent is calm, nearly empty, continuing naturally into the distance for typography to be added later. All action on the RIGHT HALF. Place the main chess piece on its base centered at x=75%, y=51% of the canvas. Whole object clearly visible from top to bottom, about 68 percent of the height of the picture, no cropped top, with a clean strong silhouette. Its tiny companion, a friendly glowing speck with four gossamer firefly wings, is nearby at x=63%. One graceful movement of light connects them. No people, no lettering, no glyphs, no cutaway, no logo, no watermark, no borders, no extra pieces. Cosmic Aletheia. Old-world astronomical chart come to life. A magnificent lapis lazuli Staunton chess KING on a small circular brass orrery pedestal, a classic recognizable small cross finial, intricate gilded trim and stars inlaid in sapphire enamel. Above a sea of low billowing indigo clouds, delicate luminous gold orbit paths curving around the king. Behind it at upper right a large pale-blue ringed planet angled diagonally, its illuminated arc and rings sweeping under the stars. A tiny winged star glows warmly. Rich velvety Prussian blue night filled with luminous ultramarine stardust and delicate gilded constellation points, torn clouds of gold dust forming the faint silhouette of a soaring whale behind the planet. Bottom edge is a few squares of a polished midnight chessboard reflecting the stars. Rich painterly brushwork, a vintage celestial atlas reimagined as an exquisite romantic fantasy matte painting. Restrained antique gold, midnight navy and cornflower blue. Keep left half deep dark navy with very sparse stars.
```

### Pixy Studies, Opening Dojo and Master Games

```text
Create ONE square illustrated triptych asset sheet for an elegant adult fantasy chess game. A perfectly SQUARE image divided edge-to-edge into exactly THREE equal-height horizontal landscape strips stacked from top to bottom. Every strip 3:1. Separate clean scenes which I will split exactly at 1/3 and 2/3 height. NO frame NO gutters NO borders NO labels NO letters or symbols anywhere. Keep each main subject fully inside its own row. All 3 scenes in this same world, with DIFFERENT compositions, vivid tactile art direction and magical light. The main subject of each sits on the RIGHT at x=74% width and halfway up that row, in the middle 70% of its height. Leave the LEFT 45% very quiet, empty atmospheric space. Put a tiny jewel-bright four-winged pixie light near the main subject in each scene. No humans. No text. Cosmic Aletheia. A celestial atlas come to life, midnight Prussian blue, antique gold, and glorious glowing ultramarine stars. Classical romantic oil landscape painting with magical fine engraved brass details. Left of each deep navy.
TOP: A large luminous blue origami-like celestial manta ray gliding through the night sky, with a tiny elegant glowing golden chess pawn floating between luminous orbital rings beside it.
MIDDLE: An observatory temple on the right with a golden astronomical dome and visible telescope peering into the milky way. A long slender arched bridge, wisps of moonlit clouds.
BOTTOM: The magnificent white marble knight CHESS PIECE of a grandmaster on a pedestal with little wing shapes engraved on it. An astronomical clock dial of glowing concentric gold arcs with no text, and a distant pale blue eclipsed sun.
```

</details>
