# MineBuild

A browser-based, Minecraft-inspired voxel sandbox prototype. MineBuild is an original project built from scratch with Three.js.

## Play

After enabling GitHub Pages, open:

https://bready645.github.io/MineBuild/

### Enable GitHub Pages
1. Open the repository's **Settings**.
2. Select **Pages** in the sidebar.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the \`main\` branch and the \`/ (root)\` folder, then save.
5. Wait for the Pages deployment to finish, then open the Play link above.

The game loads Three.js 0.187.0 from jsDelivr, so the first load requires an internet connection.

## First milestone

- Procedurally generated block terrain with trees.
- First-person camera and pointer-lock mouse look.
- WASD movement, jumping, and sprinting.
- Mine blocks with the left mouse button.
- Place the selected block with the right mouse button.
- Nine hotbar blocks with original pixel-art textures.
- Coal and iron ore deposits underground, plus unbreakable bedrock.
- Blocky voxel clouds and a simple first-person arm holding the selected block.
- World edits and the world seed saved in this browser.
- Generate a fresh world from the pause screen.

## Controls

| Input | Action |
| --- | --- |
| W A S D | Move |
| Mouse | Look around |
| Space | Jump |
| Shift | Sprint |
| Left mouse | Mine the targeted block |
| Right mouse | Place the selected block |
| 1–9 / mouse wheel | Select a hotbar block |
| R | Return to the spawn point |
| Esc | Pause / release the mouse |

## Saving

MineBuild automatically saves the world seed and block edits in your browser's local storage. This save is local to the browser and device; it is not a cloud or multiplayer save.

## Project notes

This is an early creative-mode prototype. Blocks are unlimited. Crafting, survival, inventory limits, chunk streaming, multiplayer, and mobile controls are not part of this first milestone yet.


## Visual direction

MineBuild uses original, generated 16×16 pixel-art textures and a blocky sandbox presentation. It does not bundle Minecraft's proprietary textures, sounds, models, or code.
