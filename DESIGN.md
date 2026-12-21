# Liquid Glass UI documentation

The documentation gives each glass control a quiet stage. A near-white frame, fine rules and compact navigation surround a gallery of large pale-gray tiles. The first tile makes the effect especially legible: a single clear Play button sits over a faint square grid. The grid lines give the eye something to follow through the lens.

[Introduction page](https://liquidglass.onemorethink.dev/docs) · [Full-page reference screenshot](./liquid-glass-docs.png)

## Desktop layout

Reference captured December 10, 2026, on the English v3.2 introduction page in light mode. The viewport was 1440 × 1000 and the full capture is 1440 × 9085. Dimensions below are approximate measurements from that capture.

| Region | Placement and dimensions | Treatment |
| --- | --- | --- |
| Frame | Vertical rules at x=60 and 1380, header rule at y=64 | Small outlined square markers at rule intersections |
| Header | Wordmark at x=85, centered navigation capsule about 335 × 42, repository count and theme control at right | Two weights in the LiquidGlass wordmark. White capsule with a fine border and shallow shadow |
| Left navigation | Rows start at x=77, about 216 wide and 32 high | Group labels above compact link lists. Current row has a pale rounded fill. Small status pills align to the right |
| Article | x=365 to 1107, about 742 wide | Category label, H1, one-line summary, two utility buttons, introductory paragraph, then gallery. A small next-page arrow sits opposite the category label |
| Right rail | Starts at x=1155, about 200 wide | Section links share a fine vertical rule with a dark segment at the current section. Back-to-top link precedes two outlined sponsor panels |
| Gallery | First tile spans both columns, about 742 × 607. Subsequent columns are about 365 wide with a 12 gap | Each paired row shares a height. Preserve generous demo space and let longer captions wrap |
| After the gallery | Three text sections, sponsorship note, next-page link, then footer | Footer spans the frame and groups the brand, docs, components and resources into columns |

## Color and typography

| Role | Reference value | Application |
| --- | --- | --- |
| Page / primary text | #FBFBFC / #171717 | Light canvas and dark text, from extracted branding |
| Secondary text | #66666E | Approximate neutral for descriptions, inactive links and utility icons |
| Rules | #E7E7E8 | Fine neutral border from the extracted secondary control |
| Demo tile / selected nav row / circular arrow fill | ≈ #ECECEE / #F3F3F5 / #DFDFE1 | Sampled screenshot colors, suitable as starting values |
| Demo accents | #FF6900 orange, #0A84FF blue | Extracted hues. Orange appears on Snooze, blue on selected controls. Main navigation and article copy stay neutral |

Use Cal Sans for headings, Geist for prose and interface labels, and Geist Mono for the category label and technical metadata. The extracted H1 and H2 sizes are 40px and 22px. In the screenshot the summary is approximately 17px, prose 15px with a 26px line height, navigation 13px and utilities 12px. The H1 has tight spacing. Captions pair a dark, medium-weight title with smaller muted copy.

## Components and materials

- **Gallery tile.** Use roughly 28px corner radii and 28px horizontal caption insets. Center the demo within its stage. Pin the caption near the bottom left and a 36px circular arrow near the bottom right. The page presents the caption as a link to the component docs. Keep the live control independently operable.
- **Glass control.** The Play example uses a clear 64px-high capsule. Its pale lower rim, darker upper edge and soft shadow establish depth. A roughly 40px grid fades out toward the stage edges. Use the original WebGL2 component for moving refraction. The source provides a CSS appearance before the first frame and when WebGL2 is unavailable. Reduced motion stops the springs and scrolling badge text. [Button documentation](https://liquidglass.onemorethink.dev/docs/button)
- **Demo variation.** Tabs place a white selection lens under a distance readout. The weather card overlaps bands of saturated color. The slider and switch use blue to indicate their current value. These backdrops explain what each control does and give its transparent edges something visible to bend.
- **Utilities.** Copy page and Markdown are compact outlined rectangles, approximately 28px high with a small leading icon and 6px corners. Sponsor panels use larger rounded outlines and a horizontal divider. Reserve stronger shadows for the glass controls.
- **Imagery.** The gallery uses rendered controls, type, grids and colored shapes. The individual sponsor panel contains a small circular portrait. The header wordmark is distinct from the directional arrow used on cards. [Sponsor avatar](https://avatars.githubusercontent.com/f?s=64) · [Site favicon](https://liquidglass.onemorethink.dev/favicon.ico)

## Implementation checks

At the reference width, align the title, utilities, body copy and first tile to the same left edge. Check that the grid remains visible immediately outside the Play button and that wrapped captions clear the arrow. Start with semantic navigation, links and native form behavior, then layer the glass rendering behind the control content. The source documents keyboard and focus behavior and customization through props and class names. [Introduction and rendering notes](https://liquidglass.onemorethink.dev/docs#how-it-works)

The screenshot establishes the desktop resting appearance. Mobile breakpoints, dark-theme component colors and intermediate animation frames were outside this capture. Motion and fallback behavior above come from the component documentation.
