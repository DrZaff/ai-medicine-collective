# AI Medicine Collective — external heart atlas candidate

## What to use

**Recommended for the site: `heart-atlas-rings.json`.** It contains precomputed horizontal cross sections of the new sculpted mesh, and reprojected coronary polylines in the existing coordinate system. There is no reason to re-evaluate a large implicit field in the browser for a static geometry that only undergoes rotation, pulsation and morphing.

**Source of truth: `heart-atlas.obj`.** Original hand-authored mathematical sculpture, 19,500 triangles, a single watertight orientable surface. No scan, segmentation, patient-derived mesh or existing 3D model is used. The prior `heart-model.json` is retained verbatim as an `amc-heart-1` compatibility fallback. It does not contain the additional subtractive sculpture, so replacing it alone will not display the new atlas candidate.

The two PNGs are direct renders of the actual mesh and derived contour data, not illustrative approximations.

## Anatomical refinement

- Continuous oblique ventricular mass: smoother broad RV sternocostal surface and LV apical transition, with an actual gently shaped inferior plane and refined acute margin.
- True shallow depressions of the anterior/posterior interventricular and atrioventricular sulci using locally sculpted, smooth displacement, not just lines atop adjacent ellipsoids.
- Right appendage and left appendage use asymmetric tapered lobules. The left appendage wraps adjacent to the pulmonary root without false fusion.
- Smooth spline-based great arteries and veins replace the earlier piecewise capsule scalloping; three subtly asymmetric aortic root sinus bulges and narrowed sinotubular region; precisely ordered arch branches and four pulmonary venous stubs.
- The RPA passes under the arch and behind the ascending aorta and SVC. The pulmonary arteries are kept distinct from the LA and appendage: topological checks identified unintended bridges during iteration, and these were removed without breaking the RV outflow connection.
- Vessel stumps have a rounded cut rim and shallow blind recess for a lumen-like appearance. They are **not** true patent lumens. This reconciles recognizable vessel ends with the watertight one-solid requirement.
- The eight coronary routes represent right-dominant circulation: the LAD wrapping the apex and its two diagonals, circumflex and obtuse marginal, RCA and acute marginal and PDA. Branch junctions are attached to the exact parent polylines; coronary vertices and chords are validated against the exported decimated surface, not only the original field. The short left main is naturally obscured behind the pulmonary trunk; the visible LAD/LCx share a common emergence point, not an invented exposed stem.

## Geometry and renderer handoff

Axes and units remain x = patient left (viewer right in anterior view), y = cranial, z = anterior; approximately 6 cm per model unit. Same original bounds. An 11% anterior–posterior dimensional normalization brings the gross myocardial body to approximately **11.7 × 8.3 × 6.2 cm** along its tilted long axis and perpendicular axes, close to the requested adult proportions. The model fills 89.6% of the original vertical range.

The new JSON has a **different** data contract from the compatibility model:

- `format`: `amc-heart-rings-1`
- `bounds`: original sampling bounds.
- `sampleRangeY`: actual mesh low/high y extent.
- `levelCount`: 36.
- `levels[]`: ascending y-plane heights; each `contours[]` has `closed: true` and ordered `points[]` of [x,y,z] triples. Close each contour back to its first point when drawing. **Do not connect different contours or y levels.**
- `coronaries[]`: named [x,y,z] polylines, drawn as open curves. The separate coronary JSON contains the same data.
- `camera`: suggested resting yaw −0.60 rad, pitch 0.30 rad, y-offset −0.10.
- `style`: desired near/rear opacity and coronary visibility policy. The site owns the red palette.

This is a static geometry payload (257 KB uncompressed, 36 nonempty levels, 98 closed contours, 9,130 ring vertices). It avoids measuring the surface at runtime. Flatten contour vertices only if the existing animation treats rings as particles. Preserve a deterministic point order and assign each source point a logo target; recompute target mapping for the new point count. For closed loops used as line strips, avoid duplicating a vertex for the morph target.

For a **true depth-aware hero**, load the OBJ as an invisible depth proxy if the renderer supports it. Draw a faint pass of all rings, then a depth-tested brighter pass of the near surface. Apply a small depth bias to avoid surface z-fighting. Coronaries should be individually depth-tested; otherwise the posterior coronary network appears to cross the anterior heart. The preview uses approximately 0.16–0.29 far-side intensity and 0.72–0.92 near-side intensity, with a restrained red glow. With no depth buffer, camera-space depth attenuation is the inexpensive fallback; it will not precisely hide all occluded coronaries.

Apply the same heartbeat, mouse rotation and scroll morph to all ring/coronary geometry. Consider damping the heartbeat deformation progressively toward the vessel pedicle, rather than pulsing all great vessels like ventricular myocardium. Keep the crown/arch orientation stable. Retain the original model for quick rollback. Benchmark on mobile: ring data replaces field sampling, but depth proxy and glow have their own render cost. Verify identical coordinate scaling, camera centering, and [ + ] morph after integration.

## Testing / limitations

The atlas candidate is an **illustrative normal adult exterior**, not an anatomical specimen or clinically validated medical atlas. It has no actual chamber cavities, valve leaflets, full vessel lumens, microscopic detail or tissue-specific wall thickness. The sinuses and sulci are generalized, normal interindividual variation is not modeled, and the optional ligamentum arteriosum and coronary veins are intentionally omitted. An atlas illustrator/anatomist should review the six-angle plate before making a claim of formal anatomical validation. No website code was modified; mobile performance and the live morph have not yet been tested. Numerical validation verifies the mesh and sample positions, not biological correctness.

The exported mesh has 9,752 vertices, 19,500 triangles, genus 0 (no unintended topological handles), consistent winding, and one connected component. All geometry is within bounds; the nearest boundary clearance is 0.074 model units. The maximum sampled coronary-to-mesh distance including interpolated chord points is 0.0204 units (below the 0.03 target); ring vertices and chord midpoints are within 0.0048 units. See `heart-atlas-validation.json` for numerical results, and `heart-atlas-preview.png` / `heart-atlas-hero-preview.png` for rendered checks.

## Sources checked

- OpenStax, *Anatomy and Physiology*, §19.1, figures 19.6, 19.15 (external heart and coronary circulation): https://openstax.org/books/anatomy-and-physiology/pages/19-1-heart-anatomy
- StatPearls, *Anatomy, Thorax, Heart Great Vessels*: https://www.ncbi.nlm.nih.gov/books/NBK547680/
- AATS TSRA primer, *Coronary Artery Anatomy*: https://www.aats.org/tsra-primer-coronary-artery-anatomy
- *Wilcox's Surgical Anatomy of the Heart*, external surfaces and cardiac margins, figure 2.11: https://api.pageplace.de/preview/DT0400.9781107287679_A24418096/preview-9781107287679_A24418096.pdf
- *Expert Consensus Statement: Anatomy, Imaging, and Nomenclature of Congenital Aortic Root Malformations*, external sinus/root relationship: https://www.cambridge.org/core/journals/cardiology-in-the-young/article/expert-consensus-statement-anatomy-imaging-and-nomenclature-of-congenital-aortic-root-malformations/8A2E19AC71BFD43100C1381152A3DC15

Anatomical descriptions and teaching illustrations informed original geometry; no third-party model or source geometry was copied.

## Reproduction (optional, not website code)

Run in this folder: install `requirements.txt`, run `python build_atlas.py`, then `python atlas_preview.py`, then `python verify_atlas.py`. The builder generates an intermediate implicit field file (`atlas-field.npz`) for validation; it is not a runtime asset and not included. The original `preview_heart.py` is included only as the definition of the original format's mathematical field. The resulting mesh has an enforced triangle maximum and topology checks; numerical projection and decimation versions may produce small differences from the delivered asset.
