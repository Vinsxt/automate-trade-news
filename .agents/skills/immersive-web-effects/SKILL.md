---
name: immersive-web-effects
description: Design and implement optional 3D scenes, liquid glass surfaces, moving gradients, and liquid-metal logo effects for web pages. Use when the task calls for these visual treatments, including landing pages and product catalogs.
---

# Immersive web effects

Review the rendered page and identify the primary user action. Choose effects that support its visual hierarchy. Keep headings, data, links, and keyboard focus in HTML above decorative layers.

## Choose the implementation

- [React Three Fiber](https://github.com/pmndrs/react-three-fiber) is a declarative React renderer for Three.js. Use it when React needs to compose or control a complex scene. Check React and renderer peer versions, lazy-load the canvas, cap pixel ratio, and prefer a demand-driven render loop for idle scenes. Reuse an existing Three.js renderer when it already handles the scene.
- [Liquid Glass JS](https://github.com/dashersw/liquid-glass-js) combines tint, blur, highlights, and shader refraction. Use a CSS tint and edge highlight with optional backdrop blur for small surfaces. Start with a readable solid fallback. Use sampled WebGL refraction only when the underlying imagery materially benefits and the effect can be isolated from controls and focus rings.
- [ShaderGradient](https://github.com/ruucm/shadergradient) uses configurable 3D shaders for moving color fields. Try layered CSS gradients for simple ambient lighting. Choose a shader when the brief needs procedural forms or interaction that CSS cannot express. Keep a static frame available without WebGL.
- [Liquid Logo](https://github.com/collidingScopes/liquid-logo) uses a shader to animate highlights over a logo silhouette. Keep the original mark recognizable at small sizes. For a simple glint, translate a clipped highlight on hover or keyboard focus. Use the shader technique when surface deformation is part of the brief.

Check upstream documentation and license terms before adding a package or copying code. Preserve the required notices when incorporating upstream material.

## Implement and verify

- Start with the static experience. Gate decorative motion with `prefers-reduced-motion` and stop rendering when the effect is offscreen or the document is hidden. Keep WebGL failure and context loss on a readable static fallback.
- Keep short transitions tied to an interaction. Use scroll-linked effects only for decoration and enable them where supported. Leave actions usable while assets load.
- Verify desktop, tablet, and phone in a browser. Check keyboard focus, contrast over the brightest frame, reduced motion, unavailable WebGL, and whether the scene stops rendering at rest.
- In this repository, read `docs/PRD.md` and `docs/AGENTS.md`. Preserve BPS provenance, reporting periods, product identifiers, and research actions. Use the existing colors, typography, spacing, controls, and motion tokens.
