# faithqin.com

My portfolio. A static [Astro](https://astro.build) site with a playable claw machine.

```
npm install
npm run dev      # http://localhost:4321
npm run build    # type-checks, then writes dist/
npm test         # the footer's table
```

## Where things are

| To change | Edit |
| --- | --- |
| Intro line, email, social links, résumé path | `src/site.ts` |
| A project's card and page | `src/content/work/<name>.mdx` |
| The About text and photo | `src/pages/index.astro` |
| Colours, type, frames, buttons | `src/styles/global.css` |
| Sprites, card scenes, cursor and palette | `src/pixel/` |
| The robot arm's shape and joints | `src/arm/so101.ts` |
| What the prizes say and link to | `src/arm/prizes.ts` |
| What the prizes look like | `src/arm/toys.ts` |
| Me and the robot in the footer | `src/pixel/friends.ts`, `src/pixel/robot.ts` |
| What you can do with the things on the footer's table | `src/table/` |
| The claw machine's rules and physics | `src/arm/claw.ts` |
| The cabinet and its buttons | `src/arm/cabinet.ts` |
| Mouse, touch and keyboard | `src/arm/mount.ts` |

To take a project off the site, set `show: false` at the top of its `.mdx` file. Its card, page, prizes and links all go.

Run `npm run art` after changing a sprite or the arm. It redraws the still images in `public/`.

## Credits

The arm is drawn to the proportions of the [SO-101](https://github.com/TheRobotStudio/SO-ARM100), an open-source design by The Robot Studio.

The claw machine's physics runs on [Planck.js](https://github.com/piqnt/planck.js) (MIT).

Fonts: Departure Mono and Atkinson Hyperlegible Next, both under the SIL Open Font License, served from this site.
