# Last Board Standing · art notes

Both illustrations were generated with OpenAI’s built-in image generation tool, then encoded locally as WebP using cwebp. The lobby type, buttons, hearts, pieces and bracket are separate UI elements. The board keeps the supplied Cburnett set. See [third-party notices](THIRD_PARTY_NOTICES.md).

## Palettes

REDLIGHT is the base theme. Its values were read from the live pages on 2026-12-31.

| Theme | Where it comes from |
|---|---|
| Redlight 赤 | benamuwo.me/sdz: ink `#0a0a0b`, paper `#faf9f5`, red `#ff2239`, voice `#ff5963`, spark `#ffd098`, leaning Anton capitals, Space Mono labels, `//` headings, square corners, the red thread |
| Ink on Washi 墨 | The same page turned to paper: `#f4f0e9`, ink `#151312`, seal red `#ac1026`. The light theme |
| Mind Palace 星 | maitradvaita.com: true black, ivory `#f1eee5`, gold `#d8bf8c`, rose `#e4aab5` |
| Neon Dao 道 | First Light's own default, `#79ffe4` on near-black, and the Arena's first look |
| After Hours 夜 | maitradvaita.com's Vancouver Redlight and after-hours rooms: rose `#f4a3b7`, lavender `#c4b5e2` |

Rules that hold in every theme:

- In a red room, red cannot also mean "wrong". Two hearts are ivory in Redlight, the last heart is red, and errors are amber.
- Colour is never the only sign. A seat on its last heart also has a cut corner, and the two states differ in brightness.
- The board stays quiet, so red on it only ever means check.
- The poster lettering follows the reading type a person picked. Space Mono and Plain sans replace Anton.
- `tests/themes.test.js` checks the contrast. A new theme needs a palette in `public/app.css`, a name in `THEMES` (`public/js/ui.js`) and in `public/js/first-paint.js`.

## Knight duel

[public/art/arena.webp](public/art/arena.webp) is the wide tournament poster, also used in the multiplayer lobby.

### Generation prompt

> A finished original esports chess tournament key art panorama, extra wide 3:1 horizontal splash artwork with NO lettering. High impact award-winning graphic novel illustration, intricate dry brush ink with flat vivid cyan teal, indigo black shadows, incandescent flame gold light and ivory. Like a collector's edition screen-printed adult sports manga poster. Strong, elegant, mature and graphic. The subject is the spectacular intense face-off of two giant Staunton chess KNIGHTS, unmistakably carved horse head chess pieces with sculpted manes and collars, no bodies, one carved black obsidian with electric cyan rim light on the left facing RIGHT, the other luminous ivory marble with golden rim light on the right facing LEFT. Their huge dramatically tilted profiles almost meet, eyes at same height, around a thin brilliant starburst with energetic diagonal ink strokes and tiny floating gilded specks. A broken brilliant gold halo circle frames them. Low glints of a black and ivory perspective chessboard and rising shards at the bottom. Deep black-blue distant colosseum hinted by lights, swooping teal and gold brush strokes. Strong silhouette, absolutely stunning intricate engraved line detail in the manes, ink splatter and bold areas of flat color. CRITICAL layout: BOTH chess knights and their entire duel occupy the RIGHT 63 percent of the image, the black knight centered at 51 percent and the ivory knight at 83 percent, their faces close together and fully visible in the central horizontal band, striking high contrast profiles. Far LEFT third should be quiet negative space in dark midnight navy with faint teal painterly streaks fading into darkness, for later typography. Image fills frame, absolutely no words, no lettering, no text, no numbers, no logos, no border, no watermark, no humans.

### Recoloured posters

`arena-redlight.webp`, `arena-palace.webp` and `arena-hours.webp` are made from the same picture by [scripts/recolour-art.py](scripts/recolour-art.py). It separates the gold leaf and the teal from the drawing and recolours each. The red thread and its glow are drawn by the script. No new image was generated.

## Rivals

[public/art/players.webp](public/art/players.webp) is the two-row portrait sheet. CSS selects a cell for each player in the solo edition. The names belong to this fictional event.

| Row | Left to right |
|---|---|
| 1 | Nova · Kitsune, red fox · Midas · Vesper |
| 2 | Onyx, armoured crocodile · Sol · Oracle, black ram · Raja, crowned hornbill |

### Generation prompt

> Create a precisely aligned character portrait sprite sheet in 2:1 landscape format. EXACTLY FOUR EQUAL COLUMNS and TWO EQUAL ROWS of square cells, 8 unique tightly framed head portraits. Full bleed image. All square cells touch; no gaps or borders at all. Each face centered within its own square, filling its square, since each square will be displayed separately as a tiny round avatar. Sharp spectacular graphic sports manga ink, intricate dry brush, hand inked brush strokes, screen printed high contrast anime, flat vivid colors, silhouetted against a simple single colored background. Stylish dark fantasy Afrofuturist chess tournament rivals. Dramatic, charismatic, expressive eyes, original and sophisticated. Top row left to right EXACTLY: determined adult black woman with silver long braids and golden hoop earrings on cyan, a wild red FOX with large fox ears and black tribal paint on crimson, handsome dark-skinned adult man with curly high-top hair and golden neon glasses on amber, regal adult dark-skinned woman with luminous lavender flowing hair on violet. Bottom row left to right EXACTLY: an ARMORED green CROCODILE warrior with a long toothy snout in side profile and gold scale armor on bright turquoise, a beautiful fierce East Asian adult woman with red scarf and flowing black hair on orange, a mysterious black RAM with large curled ivory horns and glowing cyan eyes on indigo background, a royal African HORNBILL bird with black & white feathers and huge banana yellow beak in profile wearing a spiked golden crown against warm orange gold background. No felines, no cats. No text whatsoever, no numbers, no logos, no lettering, no frames. Four heads in first row and four heads in second. Each square has an edge-to-edge background.
