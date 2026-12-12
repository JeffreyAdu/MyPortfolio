/**
 * The character rig the studio loads: the URL of an approved .riv file.
 *
 * `null` until professionally illustrated artwork is approved (ARCHITECTURE.md
 * §1, docs/studio/ACCEPTANCE_CRITERIA.md "visual quality"). With no rig the
 * studio renders its development state and does not start the engine.
 *
 * When the art is approved, import it here, e.g.
 *   import jeffrey from "./animation/jeffrey.riv?url";
 *   export const APPROVED_RIG_URL: string | null = jeffrey;
 *
 * Automated browser tests inject the geometric test fixture
 * (tests/fixtures/rive/) through `window.__studioTestRig`; the fixture is never
 * part of the build.
 */
export const APPROVED_RIG_URL: string | null = null;
