# Discrete cube engine

The renderer and all teaching/challenge data use this independent mathematical state. Coordinates are integer lattice positions in {-1,0,1}; orientation is an exact 3×3 row-major, determinant +1 signed permutation. Stickers keep their original local normals and colors, so no color-painting simulation is required. Twenty-six exterior cubies (8 corners, 12 edges, 6 centers) are stored, excluding the invisible core.

World directions: +X R red; +Y U yellow; +Z F green; opposite L orange/D white/B blue. Formula clockwise notation is viewed facing the named layer. Whole rotations, slices, wide turns and outer turns are exact matrix operations. Camera orientation is not a mathematical move.

- `parse`, `inverse`: Unicode primes, compact notation, wide aliases, repeat groups including grouped inverses, commutator [A,B], conjugate [A:B], nesting with length/depth safety limits. Throws NotationError.position.
- `getMove`: {axis,layers,turns}; right-hand turns in multiples of π/2.
- `solved`, `apply`, `applyAlg`, `clone`: immutable state.
- `isSame`: exact cubie identity, position, orientation including hidden center spin; `sameFacelets`: visible equivalence; `isSolved`: every face uniform, any proper cube rotation.
- `facelets`: URFDLB face keys with literal CSS color names; row-major as viewed outside each face. U top toward B; D top toward F. `validateFacelets` reconstructs legal cubie state, checks counts, identity uniqueness, sticker chirality, center rotation, orientation sums, permutation parity. Center spin is unobservable and chosen arbitrarily on import.
- `canonicalState`: rotate center reference back to original axes; `faceletString`: URFDLB face-letter string in that reference.
- `History`, `Timeline`: exact state frames and seeking; animation interpolation must be performed only by renderer and committed at legal boundaries.
- `anatomy`: cubie cycles, before/after conventional orientation, fixed/permute/orient/both and temporary changes.
- `order`: visible-state algorithm order up to configurable bound.
- `sunePath`: exact BFS through last-layer corner orientation profiles, using only U adjustments and Sune.
- `invertedCornerPath`: x2 then complete sexy move groups at DFR, D between target corners, x2 restored. Verifies final top and F2L. Both routes exhaustively tested on 27 twist profiles, 8 rotational orbits (including solved).
- `crossShortest`, `crossDistance`, `crossOptimalFirstMoves`: reverse BFS over 190,080 projected states, diameter 8 HTM. The four D-center-color edges are selected dynamically, no white-only assumption. First call lazily builds the table; use a worker if latency is significant.
- `scramble`: reproducible *random moves*, not random-state competition scramble; standard competition scramble is a separate cubing.js integration.

Tests: tests/engine.test.ts, 76 assertions/test cases at completion; independent cubing.js piece permutation and orientation comparison, inverse properties, long sequence, legal import and targeted illegal patterns, two exhaustive corner-orientation approaches, optimal cross coverage and random-state solving. 
